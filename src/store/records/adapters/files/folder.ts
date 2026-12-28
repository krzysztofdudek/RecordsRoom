import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import type { Files } from '../../ports/files.ts';

const STEP = 1024 * 1024;
function on<T>(path: string, flags: string, work: (file: number) => T) {
  const file = openSync(path, flags, 0o600);
  try {
    return work(file);
  } finally {
    closeSync(file);
  }
}
const sumIn = (path: string) => on(path, 'r', (file) => {
  const sum = createHash('sha256');
  const room = Buffer.allocUnsafe(STEP);
  for (let size = readSync(file, room); size; size = readSync(file, room)) sum.update(room.subarray(0, size));
  return sum.digest('hex');
});

/** `archive` is the whole of it. */
export function attachmentsIn(archive: string): Files {
  const folderOf = (area: string) => `${archive}/areas/${area}/files`;
  return {
    has: async (area, sum) => existsSync(`${folderOf(area)}/${sum}`),
    put: async (area, { sum, size, from, bytes }) => {
      const folder = folderOf(area);
      const [whole, part] = [`${folder}/${sum}`, `${folder}/${sum}.part`];
      if (existsSync(whole)) return size;
      const came = existsSync(part) ? statSync(part).size : 0;
      // A writer may have been stopped with all of it there, before it looked at the checksum or gave it its name.
      if (came !== size || !size) {
        if (from !== came || !bytes.length && size || came + bytes.length > size) return came;
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        on(part, 'a', (file) => {
          for (let at = 0; at < bytes.length;) at += writeSync(file, bytes, at);
          fsyncSync(file);
        });
        if (came + bytes.length < size) return came + bytes.length;
      }
      if (sumIn(part) !== sum) {
        rmSync(part);
        return 0;
      }
      renameSync(part, whole);
      for (const one of [folder, `${archive}/areas/${area}`]) on(one, 'r', fsyncSync);
      return size;
    },
  };
}
