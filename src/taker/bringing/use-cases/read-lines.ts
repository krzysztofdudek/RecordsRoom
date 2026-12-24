import { LONGEST_MESSAGE } from '../../../both/line/offers.ts';
import type { Copy } from '../domain/copy.ts';
import { linesFrom, type Line } from '../domain/lines.ts';
import type { Waiting } from '../ports/waiting.ts';

/** The lines of a copy from this byte on, as many at once as come from the disk. Half a line at the end is none yet, unless nothing comes behind it any more. */
export async function* linesOf(waiting: Waiting, { number, read, over }: Copy, from: number): AsyncGenerator<Line[] | 'damaged'> {
  const lines = linesFrom(from, LONGEST_MESSAGE);
  for (let at = from; at < read;) {
    const all = await waiting.read(number, at);
    if (all === 'damaged' || !all.length) {
      yield 'damaged';
      return;
    }
    const bytes = all.subarray(0, read - at);
    at += bytes.length;
    yield lines.take(bytes);
  }
  if (over) yield lines.rest();
}
