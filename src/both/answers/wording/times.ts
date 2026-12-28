import { dayIn, momentIn } from '../../time/offers.ts';
import type { Back } from '../domain/answer.ts';

/** The times as somebody in that zone reads them. */
export function timesIn(zone: string) {
  const full = (at: string) => { const { day, time } = momentIn(at, zone); return `${day}, ${time}`; };
  return {
    full,
    day: (at: string) => momentIn(at, zone).day,
    time: (at: string) => momentIn(at, zone).time,
    /** The end without its day when that is the same. */
    span: (from: string, to: string) => {
      const [first, last] = [full(from), full(to)];
      if (first === last) return first;
      return `${first} to ${momentIn(from, zone).day === momentIn(to, zone).day ? momentIn(to, zone).time : last}`;
    },
  };
}
/** What stands in the line of a thing that no longer holds. */
export const backOf = (back: Back, { day }: Times) => back === true ? 'taken back by the person' : `${back.why} on ${day(back.at)}`;
/** A number as people write it: 12,400. */
export const counted = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
export type Times = ReturnType<typeof timesIn>;
/** A day that has no zone, such as the Monday of a week. */
export const dayOf = (day: string) => momentIn(`${day}T00:00:00Z`, 'UTC').day;

/** A moment as the state has it: `today, 09:29`, `yesterday, 22:40`, or `6 December, 17:05`, with its year when that is another one. */
export const recentIn = (now: string, zone: string) => (at: string) => {
  const daysAgo = (Date.parse(dayIn(now, zone)) - Date.parse(dayIn(at, zone))) / (24 * 60 * 60_000);
  const { day, time } = momentIn(at, zone);
  const year = momentIn(now, zone).day.slice(-5);
  return `${daysAgo === 0 ? 'today' : daysAgo === 1 ? 'yesterday' : day.endsWith(year) ? day.slice(0, -5) : day}, ${time}`;
};
