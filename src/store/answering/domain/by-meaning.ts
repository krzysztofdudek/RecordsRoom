import type { Gap, Note } from '../../../both/answers/offers.ts';
import type { Behind } from '../../search/offers.ts';

/** How the search by meaning is, as the store knows it. `numbers`: those of the question, unless it is `off` or the model is `away`. `closed`: the hours of counting ended then, and begin `again`. */
export type Meaning = { is: 'here'; numbers: string; closed?: Closed } | { is: 'off' | 'away'; closed?: Closed };
type Closed = { since: string; again: string };

const HOUR = 60 * 60_000;
/** Before which moments what waits should be counted by now: `ever` at any hour, and `now` in view of the hours. */
export function dueBefore({ closed }: Meaning, now: string) {
  const ever = new Date(Date.parse(now) - HOUR).toISOString();
  return { ever, now: closed && closed.since < ever ? closed.since : ever };
}

/** What an answer says of the search by meaning. `ever` and `now`: what waited before these moments and is not counted. */
export function saidOf({ is, closed }: Meaning, { ever, now }: { ever?: Behind; now?: Behind }): { gaps: Gap[]; notes: Note[] } {
  if (is === 'off') return { gaps: [], notes: [{ note: 'meaning-off' }] };
  if (now?.none) return { gaps: [{ reason: 'meaning-behind' }], notes: [] };
  if (is === 'away') return { gaps: [{ reason: 'meaning-broken' }], notes: [] };
  const gaps: Gap[] = (['upTo', 'from'] as const).flatMap((which) => now?.[which] === undefined ? [] : [{ reason: 'meaning-behind', [which]: now[which] }]);
  return { gaps, notes: !gaps.length && closed && ever ? [{ note: 'meaning-hours', upTo: closed.since, again: closed.again }] : [] };
}
