import { standOf } from '../../../both/conversations/offers.ts';
import type { Thing } from '../../../both/line/offers.ts';
import { weekOf } from './week.ts';

/**
 * The places of these things in the order in which they are written: by area and week, so that few files take turns, and else as they came.
 * Of two that share a key, the one that came later is written later in any case, for a key opens the last one that has it.
 */
export function byWeek(things: Thing[], came: string): number[] {
  const last = new Map<string, { round: number; file: string }>();
  const all = things.map((thing, at) => {
    const file = `${thing.area}\n${weekOf(thing.said, came)}`;
    const { source, place, id } = standOf(thing);
    const keys = [JSON.stringify([source, place, id]), ...thing.names ?? []];
    const round = Math.max(0, ...keys.flatMap((key) => { const before = last.get(key); return before ? [before.round + Number(file < before.file)] : []; }));
    for (const key of keys) last.set(key, { round, file });
    return { at, round, file };
  });
  const compared = (a: string, b: string) => a < b ? -1 : Number(a > b);
  return all.sort((a, b) => a.round - b.round || compared(a.file, b.file) || a.at - b.at).map(({ at }) => at);
}
