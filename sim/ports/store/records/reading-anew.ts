import { createHash } from 'node:crypto';
import { apartOf, olderOf } from '../../../../src/store/records/domain/apart.ts';
import type { ReadingAnew } from '../../../../src/store/records/ports/reading-anew.ts';
import { nameOf, type Disk } from './records.ts';

/** So few come at once, so that a file is read in several stretches. */
const MOST = 3;

export function readingAnewOn(disk: Disk): ReadingAnew {
  const folderOf = (area: string, isApart: boolean) => isApart ? apartOf(olderOf(area)) : olderOf(area);
  return {
    areas: async () => [...new Set([...disk.areas.keys()].filter((one) => one.startsWith(olderOf(one.split('/')[0]!))).map((one) => one.split('/')[0]!))].toSorted(),
    files: async (area, isApart) => (disk.areas.get(folderOf(area, isApart)) ?? []).map(nameOf).toSorted(),
    after: async (area, isApart, file, number) => {
      const part = disk.areas.get(folderOf(area, isApart))?.find((one) => nameOf(one) === file);
      if (part?.damaged && part.damaged !== 'a line') return 'damaged';
      const next = (part?.pieces ?? []).filter((one) => one.number > number).slice(0, MOST);
      const isSpoilt = (one: typeof next[number]) => part?.damaged === 'a line' && one === part.pieces.at(-1);
      return { pieces: structuredClone(next.filter((one) => !isSpoilt(one))), unread: next.filter(isSpoilt).map((one) => one.number) };
    },
    words: async (area, isApart, sum) => {
      const its = disk.files.get(`${folderOf(area, isApart)} ${sum}`);
      return its?.whole ? Buffer.from(its.bytes).toString() : undefined;
    },
    attached: async (area, isApart, sum) => {
      const its = disk.files.get(`${folderOf(area, isApart)} ${sum}`);
      return its?.whole ? { size: its.bytes.length, sum: `sha256:${createHash('sha256').update(its.bytes).digest('hex')}` } : undefined;
    },
  };
}
