import type { Gap, Note } from '../../../both/answers/offers.ts';
import type { Behind } from '../../search/offers.ts';

/** How the search by meaning is, as the store knows it. `numbers`: those of the question, unless it is `off` or the model is `away`. `isUnheard`: the computer that counts new texts does not answer, or nothing was asked of it yet. `closed`: the hours of counting ended then, and begin `again`. */
export type Meaning = ({ is: 'here'; numbers: string } | { is: 'off' | 'away' }) & { closed?: Closed; isUnheard?: true };
type Closed = { since: string; again: string };

const HOUR = 60 * 60_000;
/** Before which moments what waits should be counted by now: `ever` at any hour, and `now` in view of the hours. */
export function dueBefore({ closed }: Meaning, now: string) {
  const ever = new Date(Date.parse(now) - HOUR).toISOString();
  return { ever, now: closed && closed.since < ever ? closed.since : ever };
}

/** What an answer says of the search by meaning. `ever` and `now`: what waited before these moments and is not counted. While the computer that counts is not heard, what waits is no gap. */
export function saidOf({ is, closed, isUnheard }: Meaning, { ever, now }: { ever?: Behind; now?: Behind }): { gaps: Gap[]; notes: Note[] } {
  if (is === 'off') return { gaps: [], notes: [{ note: 'meaning-off' }] };
  if (is === 'away' && (!now?.none || isUnheard)) return { gaps: [{ reason: 'meaning-broken' }], notes: [] };
  const waits: { upTo?: string; from?: string }[] = now?.none ? [{}] : (['upTo', 'from'] as const).flatMap((which) => now?.[which] === undefined ? [] : [{ [which]: now[which] }]);
  if (waits.length && isUnheard) return { gaps: [], notes: waits.map((one) => ({ note: 'meaning-waits', ...one })) };
  const gaps: Gap[] = waits.map((one) => ({ reason: 'meaning-behind', ...one }));
  return { gaps, notes: !gaps.length && closed && ever ? [{ note: 'meaning-hours', upTo: closed.since, again: closed.again }] : [] };
}
