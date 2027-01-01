import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { apartOf, areaAround, holdersOf, isOlder } from '../../domain/apart.ts';
import { idNumbers } from '../../domain/id-numbers.ts';
import type { Files } from '../../ports/files.ts';
import { bytesAt } from './bytes.ts';
import { folderIn, HALF, halfIn, MARK, SMALLER, SUM } from './names.ts';

/** Raised when the attachments get a form that the release before cannot read. Packing writes it down. 2: a picture may stand in a smaller form. */
export const FORM = 2;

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
const summed = (path: string) => on(path, 'r', (file) => {
  const sum = createHash('sha256');
  const room = Buffer.allocUnsafe(STEP);
  for (let size = readSync(file, room); size; size = readSync(file, room)) sum.update(room.subarray(0, size));
  return sum.digest('hex');
});
const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder) : [];

/** What a stop left half done beside an original: a half file goes, and of both forms the smaller one, so that the original counts. */
function cleared(archive: string) {
  const areas = namesIn(`${archive}/areas`);
  for (const area of [...areas, ...areas.map(apartOf)]) {
    const folder = folderIn(archive, area);
    for (const name of namesIn(folder)) {
      const original = SMALLER.exec(name)?.[1];
      if (name.endsWith(HALF) || original !== undefined && existsSync(`${folder}/${original}`)) rmSync(`${folder}/${name}`);
    }
  }
}

/** `archive` is the whole of it. */
export function attachmentsIn(archive: string): Files {
  cleared(archive);
  const folderOf = (area: string) => folderIn(archive, area);
  const move = (from: string, own: string, name: string, ...more: string[]) => {
    mkdirSync(own, { recursive: true, mode: 0o700 });
    renameSync(from, `${own}/${name}`);
    for (const one of [own, dirname(own), ...more]) on(one, 'r', fsyncSync);
  };
  /** The smaller forms of each folder, by the checksums of their originals, looked up once. Nobody else writes there. */
  const known = new Map<string, Map<string, string>>();
  const smallerIn = (area: string) => {
    let its = known.get(area);
    if (!its) {
      // An older archive is never made smaller, and holds many files.
      its = new Map(isOlder(area) ? [] : namesIn(folderOf(area)).flatMap((name) => { const sum = SMALLER.exec(name)?.[1]; return sum ? [[sum, name] as const] : []; }));
      known.set(area, its);
    }
    return its;
  };
  /** The name under which only a smaller form of it stands here. */
  const smaller = (area: string, sum: string) => {
    if (existsSync(`${folderOf(area)}/${sum}`)) return undefined;
    const name = smallerIn(area).get(sum);
    // Looked for before anybody hears that it is here, for a computer then lets its own copy of the original go.
    if (name === undefined || existsSync(`${folderOf(area)}/${name}`)) return name;
    smallerIn(area).delete(sum);
    return undefined;
  };
  /** Of which originals somebody asked that they come whole again, by the area and their checksum. */
  const wanted = new Set<string>();
  const keyOf = (area: string, sum: string) => `${areaAround(area)} ${sum}`;
  const setApart = async (area: string, sum: string) => {
    const name = smaller(area, sum);
    move(`${folderOf(area)}/${name ?? sum}`, folderOf(apartOf(area)), name ?? sum, folderOf(area), `${archive}/areas/${area}`);
    if (name === undefined) return;
    smallerIn(area).delete(sum);
    smallerIn(apartOf(area)).set(sum, name);
  };
  /** The original is on the disk, so the smaller forms go. */
  const cameWhole = (area: string, sum: string) => {
    for (const one of [area, apartOf(area)]) {
      const name = smallerIn(one).get(sum);
      if (name === undefined) continue;
      rmSync(`${folderOf(one)}/${name}`, { force: true });
      smallerIn(one).delete(sum);
    }
    wanted.delete(keyOf(area, sum));
  };
  return {
    has: async (area, sum) => existsSync(`${folderOf(area)}/${sum}`) || !wanted.has(keyOf(area, sum)) && smaller(area, sum) !== undefined,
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
      if (!wanted.has(keyOf(area, sum)) && (smaller(area, sum) ?? smaller(apartOf(area), sum)) !== undefined) {
        if (apart && smaller(area, sum) !== undefined) await setApart(area, sum);
        return size;
      }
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
      cameWhole(area, sum);
      return size;
    },
    askWhole: async (area, sum) => {
      const isOnlySmaller = [area, apartOf(area)].every((one) => !existsSync(`${folderOf(one)}/${sum}`)) && [area, apartOf(area)].some((one) => smaller(one, sum) !== undefined);
      if (isOnlySmaller) wanted.add(keyOf(area, sum));
      return isOnlySmaller;
    },
    originals: async (folder) => {
      const names = namesIn(folderOf(folder));
      const marked = new Set(names.filter((name) => name.endsWith(MARK)).map((name) => name.slice(0, -MARK.length)));
      return names.filter((name) => SUM.test(name) && !marked.has(name)).map((sum) => ({ sum, size: statSync(`${folderOf(folder)}/${sum}`).size }));
    },
    mark: async (folder, sum) => {
      on(`${folderOf(folder)}/${sum}${MARK}`, 'w', fsyncSync);
      on(folderOf(folder), 'r', fsyncSync);
    },
    unmark: async (folder, sum) => { rmSync(`${folderOf(folder)}/${sum}${MARK}`, { force: true }); },
    swap: async (folder, sum) => {
      const half = halfIn(archive, folder, sum);
      const name = `${sum}.${summed(half)}.webp`;
      const { size } = statSync(half);
      // The name is on the disk before the original goes, so that a power cut cannot leave neither.
      renameSync(half, `${folderOf(folder)}/${name}`);
      on(folderOf(folder), 'r', fsyncSync);
      smallerIn(folder).set(sum, name);
      rmSync(`${folderOf(folder)}/${sum}`);
      rmSync(`${folderOf(folder)}/${sum}${MARK}`, { force: true });
      on(folderOf(folder), 'r', fsyncSync);
      return size;
    },
  };
}
