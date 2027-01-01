import { createHash } from 'node:crypto';
import { apartOf, areaAround, holdersOf } from '../../../../src/store/records/domain/apart.ts';
import { holdsIdNumber } from '../../../../src/store/records/domain/id-numbers.ts';
import type { Files } from '../../../../src/store/records/ports/files.ts';
import { writing, type Disk } from './records.ts';

/** What a stop left half done beside an original goes, and of both forms the smaller one. */
function cleared(disk: Disk) {
  disk.halves?.clear();
  for (const name of [...disk.smaller?.keys() ?? []]) if (disk.files.get(name)?.whole) disk.smaller!.delete(name);
}

export function filesOn(disk: Disk): Files {
  cleared(disk);
  const wanted = new Set<string>();
  const keyOf = (area: string, sum: string) => `${areaAround(area)} ${sum}`;
  const isWhole = (area: string, sum: string) => disk.files.get(`${area} ${sum}`)?.whole === true;
  /** Whether only a smaller form of it stands here. */
  const smaller = (area: string, sum: string) => !isWhole(area, sum) && disk.smaller?.has(`${area} ${sum}`) === true;
  const move = <T>(all: Map<string, T> | undefined, area: string, sum: string) => {
    const its = all!.get(`${area} ${sum}`)!;
    all!.delete(`${area} ${sum}`);
    all!.set(`${apartOf(area)} ${sum}`, its);
  };
  const setApart = (area: string, sum: string) => {
    writing(disk, 'part');
    move<unknown>(smaller(area, sum) ? disk.smaller : disk.files, area, sum);
  };
  return {
    setApart: async (area, sum) => setApart(area, sum),
    has: async (area, sum) => isWhole(area, sum) || !wanted.has(keyOf(area, sum)) && smaller(area, sum),
    read: async (area, sum, from, most) => {
      const its = holdersOf(area).map((one) => disk.files.get(`${one} ${sum}`)).find((one) => one?.whole);
      return its && Uint8Array.from(its.bytes.subarray(from, from + most));
    },
    put: async (area, { sum, size, from, bytes, apart }) => {
      const name = `${apartOf(area)} ${sum}`;
      if (isWhole(area, sum)) {
        if (apart) setApart(area, sum);
        return size;
      }
      const there = disk.files.get(name) ?? { bytes: new Uint8Array(), whole: false };
      const came = there.bytes.length;
      if (there.whole) return size;
      if (!wanted.has(keyOf(area, sum)) && (smaller(area, sum) || smaller(apartOf(area), sum))) {
        if (apart && smaller(area, sum)) setApart(area, sum);
        return size;
      }
      const isLeft = came === size && size > 0;
      if (!isLeft && (from !== came || !bytes.length && size || came + bytes.length > size)) return came;
      writing(disk, 'part');
      const all = isLeft ? there.bytes : Buffer.concat([there.bytes, bytes]);
      const whole = all.length === size;
      const isRight = !whole || createHash('sha256').update(all).digest('hex') === sum;
      disk.files.delete(name);
      if (!isRight) return 0;
      disk.files.set(whole && !apart && !holdsIdNumber(Buffer.from(all).toString('latin1')) ? `${area} ${sum}` : name, { bytes: all, whole });
      if (whole) {
        for (const one of [area, apartOf(area)]) disk.smaller?.delete(`${one} ${sum}`);
        wanted.delete(keyOf(area, sum));
      }
      return all.length;
    },
    askWhole: async (area, sum) => {
      const isOnlySmaller = ![area, apartOf(area)].some((one) => isWhole(one, sum)) && [area, apartOf(area)].some((one) => smaller(one, sum));
      if (isOnlySmaller) wanted.add(keyOf(area, sum));
      return isOnlySmaller;
    },
    originals: async (folder) => [...disk.files].flatMap(([name, { whole, bytes }]) => {
      const [area, sum = ''] = name.split(' ');
      return area === folder && whole && !disk.tried?.has(name) ? [{ sum, size: bytes.length }] : [];
    }),
    mark: async (folder, sum) => {
      writing(disk, 'part');
      (disk.tried ??= new Set()).add(`${folder} ${sum}`);
    },
    unmark: async (folder, sum) => { disk.tried?.delete(`${folder} ${sum}`); },
    swap: async (folder, sum) => {
      writing(disk, 'part');
      const name = `${folder} ${sum}`;
      const half = disk.halves!.get(name)!;
      disk.halves!.delete(name);
      (disk.smaller ??= new Map()).set(name, half);
      disk.files.delete(name);
      disk.tried?.delete(name);
      return half.bytes.length;
    },
  };
}
