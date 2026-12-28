import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { isSign } from '../../../../both/areas/offers.ts';
import { apartOf, olderOf } from '../../domain/apart.ts';
import type { Read } from '../../domain/piece.ts';
import type { ReadingAnew } from '../../ports/reading-anew.ts';

const FILE = /^(\d{4}-\d\d-\d\d\.\d+)\.sqlite$/;
const STEP = 1024 * 1024;
/** A short step, for a file is let go of behind it. A block of a packed file is unpacked eight times then, which takes less than what is done with its lines. */
const ROOM = 2 * STEP;
const MOST = 2_000;
const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder) : [];

/** `archive` is the whole of it, and `stretch` reads on in a file of the records. */
export function readingAnewIn(archive: string, stretch: (path: string, number: number, most: number, room: number) => Read | 'damaged'): ReadingAnew {
  const folderOf = (area: string, isApart: boolean) => { const its = olderOf(area); return `${archive}/areas/${isApart ? apartOf(its) : its}`; };
  return {
    areas: async () => namesIn(`${archive}/areas`).filter((area) => isSign(area) && existsSync(folderOf(area, false))).toSorted(),
    files: async (area, isApart) => namesIn(`${folderOf(area, isApart)}/records`).flatMap((name) => FILE.exec(name)?.[1] ?? []).toSorted(),
    after: async (area, isApart, file, number) => {
      const path = `${folderOf(area, isApart)}/records/${file}.sqlite`;
      return existsSync(path) ? stretch(path, number, MOST, ROOM) : { pieces: [], unread: [] };
    },
    words: async (area, isApart, sum) => {
      const path = `${folderOf(area, isApart)}/files/${sum}`;
      return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    },
    attached: async (area, isApart, sum) => {
      const path = `${folderOf(area, isApart)}/files/${sum}`;
      if (!existsSync(path)) return undefined;
      const file = openSync(path, 'r');
      try {
        const its = createHash('sha256');
        const room = Buffer.allocUnsafe(STEP);
        let size = 0;
        for (let more = readSync(file, room); more; more = readSync(file, room)) {
          its.update(room.subarray(0, more));
          size += more;
        }
        return { size, sum: `sha256:${its.digest('hex')}` };
      } finally {
        closeSync(file);
      }
    },
  };
}
