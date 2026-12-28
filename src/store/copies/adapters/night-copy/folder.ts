import { existsSync, fsyncSync, linkSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isSign } from '../../../../both/areas/offers.ts';
import { copyInto, isClosed, isDamage, isFull, openToWrite } from '../../../../both/database.ts';
import { fromJson } from '../../../../both/json.ts';
import { apartOf, type Count } from '../../../records/offers.ts';
import type { Kept, Noted } from '../../domain/night.ts';
import type { NightCopy } from '../../ports/night-copy.ts';
import { BYTES, CLOSED, copyFlushed, FILES, LISTING, listing, namesIn, on, ORDERS, orFailure, settle, summed, TAKEN, takenIn } from './bytes.ts';

/** What stands beside the areas and cannot be made again. The orders come last. */
const FIRST = ['state.sqlite', 'key.pem', 'address.txt'];
/** The one that is being made, or waits for a word. */
const OTHER = 'new';

type Look = (path: string, area: string) => { packed: boolean; counts: Count[]; unread: number } | 'damaged';
type Wanted = { path: string; area: string; is: 'records' | 'given' | 'files'; name: string };

/** `archive` is the whole of it, and `place` the folder of the copies, which has to be there. `look` reads a file of the records through. */
export function copiesIn(archive: string, place: string, look: Look): NightCopy & { close(): void } {
  const [closed, other] = [`${place}/${CLOSED}`, `${place}/${OTHER}`];
  mkdirSync(archive, { recursive: true, mode: 0o700 });
  const state = openToWrite(`${archive}/state.sqlite`);
  state.exec('create table if not exists nights (what text primary key, said text not null) strict');
  /** What could not be noted, for the disk was full. It holds until this program ends. */
  const unsaid: Record<string, unknown> = {};

  let before = new Map<string, Kept>();
  let last: string | undefined;
  let left: Generator<Wanted> | undefined;

  const into = (path: string) => {
    const to = `${other}/${path}`;
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    return to;
  };
  const keptAt = (path: string, to: string): Kept => {
    settle(to);
    return { path, sum: summed(to), size: statSync(to).size };
  };
  const copied = (path: string) => {
    const to = into(path);
    copyInto(`${archive}/${path}`, to);
    return to;
  };
  /** By which a file that never changes is known without reading it. */
  const seenOf = (path: string) => { const { ino, size, mtimeMs } = statSync(path); return `${ino} ${size} ${mtimeMs}`; };
  const isThere = ({ sum, size }: Pick<Kept, 'sum' | 'size'>) => existsSync(`${closed}/${sum}`) && statSync(`${closed}/${sum}`).size === size;
  const linked = (one: Kept) => {
    linkSync(`${closed}/${one.sum}`, into(one.path));
    return one;
  };
  /** Copied once under its checksum, and read back. Nothing when what was read back is not what was read. */
  const once = (path: string, wanted?: string) => {
    const half = `${closed}/${OTHER}`;
    const sum = copyFlushed(`${archive}/${path}`, half);
    if (wanted !== undefined && sum !== wanted || summed(half) !== sum) return undefined;
    renameSync(half, `${closed}/${sum}`);
    return { path, sum, size: statSync(`${closed}/${sum}`).size, once: true as const };
  };
  /** What the last night had of a file that cannot be read any more. */
  const older = (path: string): Kept[] => {
    const one = before.get(path);
    if (!one || last === undefined) return [];
    if (!one.once) {
      const to = into(path);
      const sum = copyFlushed(`${place}/${last}/${path}`, to);
      return sum === one.sum && keptAt(path, to).sum === sum ? [{ ...one, older: true }] : [];
    }
    return isThere(one) ? [linked({ ...one, older: true, seen: undefined })] : [];
  };

  const ofRecords = ({ path, area, name }: Wanted): Kept[] => {
    const from = `${archive}/${path}`;
    const known = before.get(path);
    if (known?.once && known.seen === seenOf(from) && isThere(known)) return [linked(known)];
    const records = { area, file: name.replace('.sqlite', '') };
    const found = look(from, area);
    if (found === 'damaged' || found.packed && found.unread) return older(path);
    if (found.packed && isClosed(from)) {
      const seen = seenOf(from);
      const one = once(path);
      return one ? [linked({ ...one, seen, records, counts: found.counts })] : older(path);
    }
    const to = copied(path);
    const back = look(to, area);
    return back === 'damaged' ? older(path) : [{ ...keptAt(path, to), records, counts: back.counts }];
  };
  const ofGiven = ({ path }: Wanted): Kept[] => {
    try {
      return [keptAt(path, copied(path))];
    } catch (error) {
      if (!isDamage(error)) throw error;
      rmSync(`${other}/${path}`, { force: true });
      return older(path);
    }
  };
  /** It is called by its checksum. */
  const ofFiles = ({ path, area, name }: Wanted): Kept[] => {
    const there = { path, sum: name, size: statSync(`${archive}/${path}`).size, once: true as const };
    const one = isThere(there) ? there : once(path, name);
    return one ? [{ ...linked(one), counts: [{ area, things: 1 }] }] : older(path);
  };
  const HOW = { records: ofRecords, given: ofGiven, files: ofFiles };
  const NAMES = { records: /^\d{4}-\d\d-\d\d\.\d+\.sqlite$/, given: /^\d{4}-\d\d-\d\d\.sqlite$/, files: /^[\da-f]{64}$/ };

  /**
   * Each folder is looked at when its turn comes. What is kept apart comes after all else, for a thing is put there before it
   * leaves its area, and a file after the records that may name it.
   */
  function* wanted(): Generator<Wanted> {
    const signs = namesIn(`${archive}/areas`).filter(isSign);
    for (const area of [...signs, ...signs.map(apartOf)]) {
      for (const is of ['records', 'given', 'files'] as const) {
        for (const name of namesIn(`${archive}/areas/${area}/${is}`)) if (NAMES[is].test(name)) yield { path: `areas/${area}/${is}/${name}`, area, is, name };
      }
    }
  }

  return {
    last: async () => takenIn(place)[0]?.night,
    other: async () => listing.of(other),
    begin: async () => orFailure(place, () => {
      rmSync(other, { recursive: true, force: true });
      mkdirSync(closed, { recursive: true, mode: 0o700 });
      mkdirSync(other, { mode: 0o700 });
      const [one] = takenIn(place);
      last = one?.name;
      before = new Map(one?.night.files.map((file) => [file.path, file]));
      left = wanted();
      return FIRST.filter((name) => existsSync(`${archive}/${name}`)).map((name) => {
        if (name.endsWith('.sqlite')) return keptAt(name, copied(name));
        const to = into(name);
        copyFlushed(`${archive}/${name}`, to);
        return keptAt(name, to);
      });
    }),
    more: async () => orFailure(place, () => {
      const files: Kept[] = [];
      for (let [bytes, looked] = [0, 0]; bytes < BYTES && looked < FILES; looked++) {
        const next = left?.next().value as Wanted | undefined;
        if (!next) return files.length ? files : 'done';
        const kept = HOW[next.is](next);
        files.push(...kept);
        if (next.is !== 'files') bytes += kept.reduce((so, { size }) => so + size, 0);
      }
      return files;
    }),
    end: async (night) => orFailure(place, () => {
      const files = [...night.files, ...existsSync(`${archive}/${ORDERS}`) ? [keptAt(ORDERS, copied(ORDERS))] : []];
      const made = { ...night, files };
      for (const folder of new Set([closed, ...files.map(({ path }) => dirname(`${other}/${path}`))])) settle(folder);
      on(`${other}/${LISTING}.half`, 'w', (file) => {
        writeFileSync(file, listing.text(made));
        fsyncSync(file);
      });
      renameSync(`${other}/${LISTING}.half`, `${other}/${LISTING}`);
      settle(other);
      return made;
    }),
    take: async () => orFailure(place, () => {
      const night = listing.of(other);
      if (!night) return 'failed';
      const { n } = state.prepare('select coalesce(max(upto), 0) as n from numbers').get() as { n: number };
      const name = ['', ...'bcdefgh'].map((letter) => `${n}${letter}`).find((one) => !existsSync(`${place}/${one}`))!;
      renameSync(other, `${place}/${name}`);
      settle(place);
      for (const one of namesIn(place)) if (TAKEN.test(one) && one !== name) rmSync(`${place}/${one}`, { recursive: true });
      const named = new Set(night.files.map(({ sum }) => sum));
      for (const one of namesIn(closed)) if (!named.has(one)) rmSync(`${closed}/${one}`);
      return undefined;
    }),
    noted: async () => {
      const rows = state.prepare('select what, said from nights').all() as { what: string; said: string }[];
      return { ...Object.fromEntries(rows.map(({ what, said }) => [what, fromJson(said)])), ...unsaid } as Noted;
    },
    note: async (what) => {
      for (const [name, said] of Object.entries(what)) {
        try {
          state.prepare('insert into nights values (?, ?) on conflict (what) do update set said = excluded.said').run(name, JSON.stringify(said));
          delete unsaid[name];
        } catch (error) {
          if (!isFull(error)) throw error;
          unsaid[name] = said;
        }
      }
    },
    close: () => state.close(),
  };
}
