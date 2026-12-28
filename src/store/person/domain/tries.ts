import type { Clock } from '../../../both/time/offers.ts';

const MOST = 5;
export const WAIT = 15 * 60_000;
/** The wrong tries of each computer since the last right one, by its name. They outlive a start. */
export type Wrong = { all(): [string, number][]; set(computer: string, count: number): unknown; delete(computer: string): unknown };

/** Counts the wrong tries of each computer. The wait counts the time that passes, for a clock may be set, and begins anew with a start. */
export function triesOf(clock: Clock, kept: Wrong) {
  const wrong = new Map(kept.all());
  const shut = new Map<string, string>();
  const forget = (computer: string) => {
    shut.delete(computer);
    if (wrong.delete(computer)) kept.delete(computer);
  };
  const shutOut = (computer: string) => {
    shut.set(computer, new Date(Date.parse(clock.now()) + WAIT).toISOString());
    clock.later(WAIT, () => forget(computer));
  };
  for (const [computer, count] of wrong) if (count >= MOST) shutOut(computer);
  return async (computer: string, isRight: () => Promise<boolean>): Promise<'yes' | 'no' | { until: string }> => {
    const until = shut.get(computer);
    if (until !== undefined) return { until };
    // Counted before it is looked at, so that many at once are not more than five.
    const count = (wrong.get(computer) ?? 0) + 1;
    wrong.set(computer, count);
    kept.set(computer, count);
    if (count === MOST) shutOut(computer);
    if (!await isRight()) return 'no';
    forget(computer);
    return 'yes';
  };
}
