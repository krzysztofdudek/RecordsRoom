import type { Clock } from '../../../both/time/offers.ts';

const MOST = 5;
export const WAIT = 15 * 60_000;

/** Counts the wrong tries of each computer. The wait counts the time that passes, for a clock may be set. */
export function triesOf(clock: Clock) {
  const wrong = new Map<string, number>();
  const shut = new Map<string, string>();
  return async (computer: string, isRight: () => Promise<boolean>): Promise<'yes' | 'no' | { until: string }> => {
    const until = shut.get(computer);
    if (until !== undefined) return { until };
    // Counted before it is looked at, so that many at once are not more than five.
    const count = (wrong.get(computer) ?? 0) + 1;
    wrong.set(computer, count);
    if (count === MOST) {
      shut.set(computer, new Date(Date.parse(clock.now()) + WAIT).toISOString());
      clock.later(WAIT, () => {
        shut.delete(computer);
        wrong.delete(computer);
      });
    }
    if (!await isRight()) return 'no';
    wrong.delete(computer);
    shut.delete(computer);
    return 'yes';
  };
}
