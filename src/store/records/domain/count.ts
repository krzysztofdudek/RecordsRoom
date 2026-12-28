import type { Piece } from './piece.ts';
import { momentOf } from './week.ts';

/** So many things of an area, which is named by its sign: those that this computer brought, said in this month, or without the two the files that things name. */
export type Count = { area: string; computer?: string; month?: string; things: number };

export type Counted = Pick<Piece, 'computer' | 'said' | 'came'>;
export const monthOf = ({ said, came }: Counted) => new Date(momentOf(said, came)).toISOString().slice(0, 7);
/** How many there are of each computer and month. */
export function countsOf(area: string, pieces: Iterable<Counted>) {
  const all = new Map<string, Required<Count>>();
  for (const piece of pieces) {
    const [computer, month] = [piece.computer, monthOf(piece)];
    const key = `${month} ${computer}`;
    const one = all.get(key) ?? { area, computer, month, things: 0 };
    all.set(key, { ...one, things: one.things + 1 });
  }
  return [...all.values()];
}
