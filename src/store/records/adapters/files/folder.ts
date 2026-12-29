import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { apartOf, holdersOf } from '../../domain/apart.ts';
import { idNumbers } from '../../domain/id-numbers.ts';
import type { Files } from '../../ports/files.ts';
import { bytesAt } from './bytes.ts';

const STEP = 1024 * 1024;
function on<T>(path: string, flags: string, work: (file: number) => T) {
  const file = openSync(path, flags, 0o600);
  try {
    return work(file);
  } finally {
    closeSync(file);
  }
}
/** The checksum of a file, and whether an ID number stands in it. One sign for each byte is enough for digits and Latin letters. */
const lookedThrough = (path: string) => on(path, 'r', (file) => {
  const sum = createHash('sha256');
  const numbers = idNumbers();
  const room = Buffer.allocUnsafe(STEP);
  let size = readSync(file, room);
  do {
    sum.update(room.subarray(0, size));
    const text = room.toString('latin1', 0, size);
    size = size && readSync(file, room);
    numbers.take(text, !size);
  } while (size);
  return { sum: sum.digest('hex'), holds: numbers.found() };
});

/** `archive` is the whole of it. */
export function attachmentsIn(archive: string): Files {
  const folderOf = (area: string) => `${archive}/areas/${area}/files`;
  const move = (from: string, own: string, sum: string, ...more: string[]) => {
    mkdirSync(own, { recursive: true, mode: 0o700 });
    renameSync(from, `${own}/${sum}`);
    for (const one of [own, dirname(own), ...more]) on(one, 'r', fsyncSync);
  };
  const setApart = async (area: string, sum: string) => move(`${folderOf(area)}/${sum}`, folderOf(apartOf(area)), sum, folderOf(area), `${archive}/areas/${area}`);
  return {
    has: async (area, sum) => existsSync(`${folderOf(area)}/${sum}`),
    read: async (area, sum, from, most) => {
      for (const one of holdersOf(area)) {
        const found = bytesAt(`${folderOf(one)}/${sum}`, from, most);
        if (found) return found;
      }
      return undefined;
    },
    setApart,
    put: async (area, { sum, size, from, bytes, apart }) => {
      const folder = folderOf(apartOf(area));
      if (existsSync(`${folderOf(area)}/${sum}`)) {
        if (apart) await setApart(area, sum);
        return size;
      }
      if (existsSync(`${folder}/${sum}`)) return size;
      const part = `${folder}/${sum}.part`;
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
      const found = lookedThrough(part);
      if (found.sum !== sum) {
        rmSync(part);
        return 0;
      }
      move(part, apart || found.holds ? folder : folderOf(area), sum, folder, dirname(folder), `${archive}/areas/${area}`);
      return size;
    },
  };
}
