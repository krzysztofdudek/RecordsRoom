import { createHash } from 'node:crypto';
import type { Said, Smaller } from '../../../../src/store/records/ports/smaller.ts';
import type { Disk } from './records.ts';

/** No picture of fewer bytes gets smaller. */
const SMALLEST = 48;

/**
 * Makes a picture smaller by keeping its first half, as soon as somebody asks. `disk.pictures` says what is wrong with the
 * program or the computer: `short` of memory, `broken` so that nothing comes of it, `silent` over the next one alone, or `slow`
 * so that no picture is done yet.
 */
export function smallerOn(disk: Disk): Smaller {
  let under: { area: string; sum: string } | 'trial' | undefined;
  let said: Said = 'silent';
  let made: string | undefined;
  const ask = (): Said => {
    if (!under) return said;
    const how = disk.pictures ?? {};
    if (how.slow && under !== 'trial') return 'busy';
    const one = under;
    under = undefined;
    if (how.broken) return said = 'silent';
    if (one === 'trial') return said = 'made';
    if (how.silent) {
      delete how.silent;
      return said = 'silent';
    }
    const name = `${one.area} ${one.sum}`;
    const bytes = disk.files.get(name)!.bytes;
    if (bytes.length < SMALLEST) return said = 'not';
    const half = Buffer.concat([Buffer.from('smaller '), bytes.subarray(0, bytes.length >> 1)]);
    (disk.halves ??= new Map()).set(name, { sum: createHash('sha256').update(half).digest('hex'), bytes: half });
    made = name;
    return said = 'made';
  };
  return {
    start: (job) => {
      if (under || disk.pictures?.short) return false;
      under = job ?? 'trial';
      return true;
    },
    ask,
    drop: () => {
      if (made !== undefined) disk.halves?.delete(made);
      made = under = undefined;
      said = 'silent';
    },
  };
}
