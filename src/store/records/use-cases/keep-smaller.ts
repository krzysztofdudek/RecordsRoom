import type { DiskRoom } from '../../../both/room/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import type { Log } from '../../../both/faults/offers.ts';
import { HEAD, pngHead } from '../domain/png.ts';
import type { Files } from '../ports/files.ts';
import type { Records } from '../ports/records.ts';
import type { Smaller } from '../ports/smaller.ts';
import { naming, type Picture } from './make-smaller.ts';

const HOUR = 60 * 60_000;
/** So much more than the next night has to copy has to be free, and so many bytes of new files come until that is reckoned again. */
const SPARE = 1_000_000_000;

/** `on`: the person wants them smaller. `copying`: a copy is under way. `night`: what the last good one holds, and how much the next has to copy, nothing when that cannot be said. */
type Ports = {
  clock: Clock; log: Log; records: Records; files: Files; smaller: Smaller; room: DiskRoom; there: DiskRoom; floor(): Promise<number>; on(): boolean; copying(): boolean;
  night: { paths(): Promise<Set<string>>; needs(): Promise<number | undefined> };
};

/**
 * One step at a time, and none waits for a picture. `busy`: the program is at work, ask again soon. `more`: there is more to do.
 * `done`: there is nothing to do for now.
 */
export function smallerKept({ clock, log, records, files, smaller, room, there, floor, on, copying, night }: Ports) {
  const named = naming({ records, files, clock, log });
  let proved: boolean | undefined;
  let running: { trial: true } | Picture | undefined;
  /** When the room was reckoned, and how many bytes of new files there may be until it is again, less those that came. */
  let reckoned: { at: number; left: number } | undefined;

  const isRoom = async () => {
    const now = Date.parse(clock.now());
    if (!reckoned || Math.abs(now - reckoned.at) >= HOUR) {
      const [needs, under] = [await night.needs(), await floor()];
      const fits = needs !== undefined && await there.free() >= needs + under + SPARE && await room.free() >= under + SPARE;
      reckoned = { at: now, left: fits ? SPARE : 0 };
    }
    return reckoned.left > 0;
  };

  /** The trial ended, or the picture did. */
  const ended = async (one: NonNullable<typeof running>) => {
    const said = smaller.ask();
    if (said === 'busy') return 'busy' as const;
    if ('trial' in one) {
      running = undefined;
      proved = said === 'made';
      if (!proved) log.say('pictures are not made smaller, for the program for that failed its trial');
      return 'more' as const;
    }
    // A picture over which it ended without a word leaves the doubt whether it works at all.
    if (said === 'silent') proved = undefined;
    if (said !== 'made') {
      running = undefined;
      return 'more' as const;
    }
    // A piece may have come meanwhile that names it, and it is read before anything is put in place.
    if (await named.readOn() !== 'all' || copying()) return 'busy' as const;
    running = undefined;
    // The person may have taken their yes back while it was made.
    if (!on()) {
      smaller.drop();
      await files.unmark(one.folder, one.sum);
    } else if (!named.isLookedAt(one)) smaller.drop();
    else {
      const size = await files.swap(one.folder, one.sum);
      if (reckoned) reckoned.left -= size;
    }
    return 'more' as const;
  };

  return async (): Promise<'busy' | 'more' | 'done'> => {
    if (running) return ended(running);
    if (!on() || proved === false) return 'done';
    if (!await named.isAny()) return 'done';
    if (await named.readOn() === 'more') return 'more';
    const inNight = await night.paths();
    const picture = await named.next((folder, sum) => inNight.has(`areas/${folder}/files/${sum}`));
    if (!picture) return 'done';
    if (proved === undefined) {
      if (!smaller.start()) return 'done';
      running = { trial: true };
      return 'busy';
    }
    if (!await isRoom()) return 'done';
    const { folder, sum } = picture;
    const head = pngHead(await files.read(folder, sum, 0, HEAD) ?? new Uint8Array());
    // Before anything is begun: a picture over which the program or the writer ends is not begun again.
    await files.mark(folder, sum);
    if (!head) return 'more';
    if (!smaller.start({ area: folder, sum, width: head.width, height: head.height })) {
      await files.unmark(folder, sum);
      return 'done';
    }
    running = picture;
    return 'busy';
  };
}
