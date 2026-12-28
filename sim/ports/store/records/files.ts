import { createHash } from 'node:crypto';
import type { Files } from '../../../../src/store/records/ports/files.ts';
import { writing, type Disk } from './records.ts';

export const filesOn = (disk: Disk): Files => ({
  has: async (area, sum) => disk.files.get(`${area} ${sum}`)?.whole === true,
  put: async (area, { sum, size, from, bytes }) => {
    const name = `${area} ${sum}`;
    const there = disk.files.get(name) ?? { bytes: new Uint8Array(), whole: false };
    const came = there.bytes.length;
    if (there.whole) return size;
    const isLeft = came === size && size > 0;
    if (!isLeft && (from !== came || !bytes.length && size || came + bytes.length > size)) return came;
    writing(disk, 'part');
    const all = isLeft ? there.bytes : Buffer.concat([there.bytes, bytes]);
    const whole = all.length === size;
    const isRight = !whole || createHash('sha256').update(all).digest('hex') === sum;
    if (isRight) disk.files.set(name, { bytes: all, whole });
    else disk.files.delete(name);
    return isRight ? all.length : 0;
  },
});
