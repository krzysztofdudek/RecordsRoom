import { LOOKED_AT } from '../../../both/conversations/offers.ts';
import type { Log } from '../../../both/faults/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { isBrought } from '../../../both/line/offers.ts';
import { apartOf, isOlder } from '../domain/apart.ts';
import { LIMITS } from '../domain/png.ts';
import type { Numbered } from '../domain/piece.ts';
import type { Files } from '../ports/files.ts';
import type { Records } from '../ports/records.ts';

/** So many pieces at most, with so many bytes of their texts, are read in one step. */
const MOST = 500;
const ROOM = 4 * 1024 * 1024;
/** An area that waits is looked at again after this long, for why it does may have passed. */
const AGAIN = 60 * 60_000;

/** What the pieces of one area name. `only`: by the checksum, whether every piece that names it looked at it. */
type Named = { only: Map<string, boolean>; read: Map<string, number>; files: Map<string, Record<string, number>>; upTo?: number; waits?: number; isTold?: true };
/** One picture that may be made smaller, in the folder in which it lies. */
export type Picture = { area: string; folder: string; sum: string; size: number };

const isLook = (source: string, of: string) => source === 't3' && of === LOOKED_AT;

/**
 * The store goes by what names a file, and not by the file. It reads of all pieces of an area, with what is kept apart in it,
 * which files they name, and reads on with each new piece. What was read is kept until this program ends, and only grows.
 * What a damaged line still names stays as it came. Where nothing says what is named, the whole area waits.
 */
export function naming({ records, files, clock, log }: { records: Records; files: Pick<Files, 'originals'>; clock: Clock; log: Log }) {
  const areas = new Map<string, Named>();
  const of = (area: string) => {
    const its: Named = areas.get(area) ?? { only: new Map(), read: new Map(), files: new Map() };
    areas.set(area, its);
    return its;
  };
  const note = (its: Named, pieces: Numbered[]) => {
    for (const { source, files: named = [] } of pieces) {
      for (const one of named) if (isBrought(one)) its.only.set(one.sum, (its.only.get(one.sum) ?? true) && isLook(source, one.of));
    }
  };
  const own = async () => (await records.areas()).filter((area) => !isOlder(area) && area === area.split('/')[0]);

  const wait = (its: Named) => {
    its.waits = Date.parse(clock.now()) + AGAIN;
    if (!its.isTold) log.say('pictures of one area are not made smaller for now, for not all of its records can be read');
    its.isTold = true;
  };

  /** One stretch of one file. `all` when nothing is left to read, so the pieces say all that they name. */
  const readOn = async (): Promise<'more' | 'all'> => {
    const there = await records.areas();
    const upTo = await records.last();
    for (const area of await own()) {
      const its = of(area);
      const isRetry = its.waits !== undefined;
      if (isRetry && Date.parse(clock.now()) < its.waits!) continue;
      const folders = [area, apartOf(area)].filter((folder) => there.includes(folder));
      if (isRetry) for (const folder of folders) await records.again(folder);
      // The files are looked through once for all that came in since.
      if (isRetry || its.upTo !== upTo) {
        const found = await Promise.all(folders.map(async (folder) => [folder, await records.all(folder)] as const));
        if (found.some(([, some]) => some === undefined)) {
          wait(its);
          continue;
        }
        its.waits = undefined;
        its.files = new Map(found as [string, Record<string, number>][]);
        its.upTo = upTo;
      }
      for (const [folder, held] of its.files) {
        for (const [file, highest] of Object.entries(held)) {
          const key = `${folder} ${file}`;
          const from = its.read.get(key) ?? 0;
          if (from >= highest) continue;
          const found = await records.after(folder, file, from, MOST, ROOM);
          const damaged = typeof found === 'string' ? undefined : found.unread.length ? await records.namedBy(folder, file, found.unread) : [];
          if (typeof found === 'string' || !damaged) wait(its);
          else {
            note(its, found.pieces);
            for (const sum of damaged) its.only.set(sum, false);
            its.read.set(key, Math.max(found.pieces.at(-1)?.number ?? 0, found.unread.at(-1) ?? 0) || highest);
          }
          return 'more';
        }
      }
    }
    return 'all';
  };

  /** Whether every piece that names it looked at it. Asked once `readOn` said `all`. */
  const isLookedAt = ({ area, sum }: Pick<Picture, 'area' | 'sum'>) => {
    const its = of(area);
    return its.waits === undefined && its.only.get(sum) === true;
  };

  /** Nothing is read for nothing: without a picture that could be one, no piece has to say anything. */
  const isAny = async () => {
    for (const area of await own()) {
      for (const folder of [area, apartOf(area)]) if ((await files.originals(folder)).some(({ size }) => size <= LIMITS.bytes)) return true;
    }
    return false;
  };

  /** What came since the last good night goes first, so that its original never gets into a copy. Then the largest. */
  const next = async (isInNight: (folder: string, sum: string) => boolean): Promise<Picture | undefined> => {
    let best: Picture & { isOld: boolean } | undefined;
    for (const area of await own()) {
      for (const folder of [area, apartOf(area)]) {
        for (const { sum, size } of await files.originals(folder)) {
          if (size > LIMITS.bytes || !isLookedAt({ area, sum })) continue;
          const isOld = isInNight(folder, sum);
          if (!best || Number(best.isOld) - Number(isOld) > 0 || best.isOld === isOld && size > best.size) best = { area, folder, sum, size, isOld };
        }
      }
    }
    if (!best) return undefined;
    const { isOld: _, ...picture } = best;
    return picture;
  };

  return { isAny, readOn, isLookedAt, next };
}
