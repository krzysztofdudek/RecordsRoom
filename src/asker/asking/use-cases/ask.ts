import { nobody, type Reason } from '../../../both/answers/offers.ts';
import type { Answer, Heard, StoreLine } from '../../../both/line/offers.ts';
import { dayIn, type Clock } from '../../../both/time/offers.ts';
import type { OwnTaker } from '../ports/own-taker.ts';

/** `store` is the line to the store, and `on` the computer on which that is. */
type Ports = { clock: Clock; taker: OwnTaker; store: Pick<StoreLine, 'ask'>; on: string };
/** `conversations`: the names of the one that asks. */
type Asks = { conversations: { source: string; place: string }[]; zone: string; question: unknown };

function why(heard: Exclude<Heard, { said: 'answered' }>, on: string, away: string | undefined): Reason {
  switch (heard.said) {
    case 'away':
    case 'stranger': return { reason: 'store-away', ...away === undefined ? {} : { since: away } };
    case 'no-key': return { reason: 'no-key' };
    case 'key-taken-back': return { reason: 'key-taken-back', at: heard.at };
    case 'too-old': return { reason: 'too-old' };
    case 'store-too-old': return { reason: 'too-old', on };
    default: return { reason: 'failed' };
  }
}

/** Asks the archive for an agent. The area is that of its conversation, and what this end cannot find out it says itself. */
export async function ask({ clock, taker, store, on }: Ports, { conversations, zone, question }: Asks): Promise<Answer> {
  const whose = await taker.whoseIs(conversations.map(({ place }) => place));
  if (whose === 'away') return nobody({ reason: 'failed', here: true }, zone);
  const { area, away } = whose;
  if (area === undefined) return nobody({ reason: 'area-unknown' }, zone);
  const heard = await store.ask({ area, conversations, zone, day: dayIn(clock.now(), zone), question });
  return heard.said === 'answered' ? heard.answer : nobody(why(heard, on, away), zone);
}
