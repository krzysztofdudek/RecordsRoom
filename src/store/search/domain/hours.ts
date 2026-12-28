import { beginningOf, dayIn } from '../../../both/time/offers.ts';

const DAY = 24 * 60 * 60_000;
/** Between which times of a day texts are counted, by the clock of the store. */
export type Hours = { from: string; to: string; zone: string };

/** Nothing within the hours. Else when they ended last, and when they begin again. */
export function closedAt(now: string, { from, to, zone }: Hours): { since: string; again: string } | undefined {
  const at = Date.parse(now);
  const days = [-DAY, 0, DAY].map((ms) => dayIn(new Date(at + ms).toISOString(), zone));
  const [begin, end] = [from, to].map((time) => days.map((day) => beginningOf(day, zone, time))) as [number[], number[]];
  const since = Math.max(...end.filter((one) => one <= at));
  return begin.some((one) => one <= at && one > since) ? undefined : { since: new Date(since).toISOString(), again: new Date(Math.min(...begin.filter((one) => one > at))).toISOString() };
}
