import { momentIn } from '../../time/offers.ts';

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
/** A number as people write it: 12,400. */
export const counted = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
export type Times = ReturnType<typeof timesIn>;
/** A day that has no zone, such as the Monday of a week. */
export const dayOf = (day: string) => momentIn(`${day}T00:00:00Z`, 'UTC').day;
