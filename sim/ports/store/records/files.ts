import { createHash } from 'node:crypto';
import { apartOf, holdersOf } from '../../../../src/store/records/domain/apart.ts';
import { holdsIdNumber } from '../../../../src/store/records/domain/id-numbers.ts';
import type { Files } from '../../../../src/store/records/ports/files.ts';
import { writing, type Disk } from './records.ts';

const setApart = (disk: Disk, area: string, sum: string) => {
  writing(disk, 'part');
  const its = disk.files.get(`${area} ${sum}`)!;
  disk.files.delete(`${area} ${sum}`);
  disk.files.set(`${apartOf(area)} ${sum}`, its);
};
export const filesOn = (disk: Disk): Files => ({
  setApart: async (area, sum) => setApart(disk, area, sum),
  has: async (area, sum) => disk.files.get(`${area} ${sum}`)?.whole === true,
  read: async (area, sum, from, most) => {
    const its = holdersOf(area).map((one) => disk.files.get(`${one} ${sum}`)).find((one) => one?.whole);
    return its && Uint8Array.from(its.bytes.subarray(from, from + most));
  },
  put: async (area, { sum, size, from, bytes, apart }) => {
    const name = `${apartOf(area)} ${sum}`;
    if (disk.files.get(`${area} ${sum}`)?.whole) {
      if (apart) setApart(disk, area, sum);
      return size;
    }
    const there = disk.files.get(name) ?? { bytes: new Uint8Array(), whole: false };
    const came = there.bytes.length;
    if (there.whole) return size;
    const isLeft = came === size && size > 0;
    if (!isLeft && (from !== came || !bytes.length && size || came + bytes.length > size)) return came;
    writing(disk, 'part');
    const all = isLeft ? there.bytes : Buffer.concat([there.bytes, bytes]);
    const whole = all.length === size;
    const isRight = !whole || createHash('sha256').update(all).digest('hex') === sum;
    disk.files.delete(name);
    if (isRight) disk.files.set(whole && !apart && !holdsIdNumber(Buffer.from(all).toString('latin1')) ? `${area} ${sum}` : name, { bytes: all, whole });
    return isRight ? all.length : 0;
  },
});
