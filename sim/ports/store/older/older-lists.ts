import { createHash } from 'node:crypto';
import type { OlderLists } from '../../../../src/store/older/ports/older-lists.ts';

const byBytes = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const summedUp = (lines: string[]) => ({ lines: lines.length, sum: `sha256:${createHash('sha256').update(lines.map((line) => `${line}\n`).join('')).digest('hex')}` });
/** The lists of a folder by their names, nothing for one that was never made. `disk` has room for so many more lines. */
export function listsOn(folders: Map<string, Map<string, string[]>>, name: string, disk: { lines: number } = { lines: Infinity }): OlderLists {
  const waiting = new Map<string, string[]>();
  let isFull = false;
  return {
    place: () => folders.has(name) ? name : undefined,
    begin: () => {
      if (!folders.has(name)) folders.set(name, new Map());
      waiting.clear();
    },
    sorting: () => {
      const held: string[] = [];
      return { put: (line) => { held.push(line); }, all: () => held.toSorted(byBytes) };
    },
    write: (list, lines) => {
      const all = [...lines];
      isFull ||= all.length > disk.lines;
      waiting.set(list, all);
      return summedUp(all);
    },
    settle: (last) => {
      if (last) folders.get(name)!.delete(last);
      for (const [list, lines] of waiting) folders.get(name)!.set(list, lines);
      waiting.clear();
    },
    isShort: () => isFull,
    drop: () => waiting.clear(),
    read: (list) => folders.get(name)?.get(list),
    summed: (list) => { const lines = folders.get(name)?.get(list); return lines && summedUp(lines); },
  };
}
