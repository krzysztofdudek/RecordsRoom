import type { T3File } from '../../../both/conversations/offers.ts';
import type { FileOf } from '../../../both/line/offers.ts';
import type { SourceT3 } from '../../sources/offers.ts';
import { begunFile, type Copy } from '../domain/copy.ts';
import { lookedThrough } from '../domain/fetched.ts';
import type { Waiting } from '../ports/waiting.ts';
import { giveUp, keep, type Room, type Shelf } from './make-room.ts';

/** So much of a file is read at once, and goes in one message. In base64 it is half a megabyte. */
export const PIECE = 384 * 1024;

/** The copy of a file that has all of it. */
export const heldFile = ({ files }: Shelf, sum: string) => [...files.values()].find((one) => one.whole && !one.damaged && !one.kept && one.place === sum);

/** The same name for the same file of the same row. */
export const nameOfFile = (thread: string, row: string, { path, at }: T3File) => JSON.stringify([thread, row, path, at]);

type Ports = { t3: SourceT3; waiting: Waiting; room: Room };
/** Takes a file that this row names into a copy of its own, once for each checksum, and says what the row can say of it. What was fetched for the row before stands, whatever became of the file since. `name` is that of `nameOfFile`. */
export async function fetchFile({ t3, waiting, room }: Ports, shelf: Shelf, name: string, file: T3File): Promise<FileOf | 'full'> {
  const { of } = file;
  const letGo = async (copy: Copy) => {
    const next = { ...copy, kept: copy.read };
    // Without room to note it, it stands until the next time.
    if (copy.number && await waiting.letGo(next) !== 'full') shelf.files.set(copy.number, next);
  };
  for (const one of [...shelf.files.values()].filter(({ path }) => path === name)) {
    if (one.whole && !one.damaged) {
      shelf.fresh.add(one.place);
      return { of, sum: one.place, size: one.read };
    }
    // A taker that was killed left a part of it.
    if (one.kept < one.read) await letGo(one);
  }

  const looks = lookedThrough(file);
  for (let copy = begunFile(name, file); ;) {
    const got = await t3.file(file, copy.read, PIECE);
    let not = typeof got === 'string' ? got : looks.take(got);
    if (!not && typeof got !== 'string' && !copy.read && !await room.fits(got.size)) {
      // Then nothing at all fits any more, and the row waits too.
      if (!await room.fits()) return 'full';
      not = 'no-room';
    }
    if (not || typeof got === 'string') {
      await letGo(copy);
      return { of, not: not ?? 'gone' };
    }
    const { bytes } = got;
    const sum = looks.sum();
    // Read to its end, and once more behind it: so it was the same file all the while.
    const isWhole = !bytes.length;
    const twin = isWhole ? heldFile(shelf, sum) : undefined;
    const kept = await keep(waiting, shelf, { ...copy, read: copy.read + bytes.length, ...isWhole ? { whole: true, place: sum } : {} }, bytes);
    if (kept === 'full') {
      await letGo(copy);
      room.isShort();
      return 'full';
    }
    copy = kept;
    if (!isWhole) continue;
    shelf.fresh.add(sum);
    if (twin) await letGo(copy);
    return { of, sum, size: copy.read };
  }
}

/** The same once more, when the disk did not give back what was fetched, or it was let go. */
export async function fetchAgain(ports: Ports, shelf: Shelf, { of, sum }: { of: string; sum: string }): Promise<FileOf | 'full'> {
  for (const one of [...shelf.files.values()].filter(({ whole, place }) => whole && place === sum)) {
    if (await giveUp(ports.waiting, shelf, one) === 'full') return 'full';
    const got = await fetchFile(ports, shelf, one.path, one.file!);
    if (got === 'full' || 'sum' in got && got.sum === sum) return got;
  }
  return { of, not: 'gone' };
}
