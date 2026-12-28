import { searchedIn } from '../../records/offers.ts';
import type { IndexWriting } from '../ports/index-writing.ts';

const PIECES = 512;
const slices = (numbers: number[]) => Array.from({ length: Math.ceil(numbers.length / PIECES) }, (_, n) => numbers.slice(n * PIECES, (n + 1) * PIECES));

/**
 * What a deletion took out of the records goes from the index too. It gives back by which letters each text that went is
 * looked for in the files, or `full` when there is no room to write them anew. Asked again, after that or after a stop, it
 * goes on where it was and still gives back all of them, until `proven`.
 */
export async function forget(index: IndexWriting, area: string, numbers: number[]) {
  for (const some of slices(numbers)) if (await index.remove(area, some, 'kept') === 'full') return 'full';
  return await index.anew(area) ?? index.signsOf(area, numbers);
}
/** Takes out what went to another place in the records. No reader finds it from then on, and what it leaves behind in the file goes when the follower has nothing else to do. The file of the records, which holds nothing behind `upTo` any more, counts as read up to there. */
export async function hide(index: IndexWriting, folder: string, name: string, numbers: number[], upTo: number) {
  const { area, file } = searchedIn(folder, name);
  return await index.remove(area, numbers, 'dropped') ?? index.rewind(area, file, upTo);
}
/** Nothing of these was found any more, so nobody has to know what to look for. */
export async function proven(index: IndexWriting, area: string, numbers: number[]) {
  for (const some of slices(numbers)) if (await index.letGo(area, some) === 'full') return 'full';
  return 'done';
}
