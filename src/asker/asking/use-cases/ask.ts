import { nobody } from '../../../both/answers/offers.ts';
import type { Answer, StoreLine } from '../../../both/line/offers.ts';
import { dayIn, type Clock } from '../../../both/time/offers.ts';
import { why } from '../domain/why.ts';
import type { OwnTaker } from '../ports/own-taker.ts';

/** `store` is the line to the store, and `on` the computer on which that is. */
type Ports = { clock: Clock; taker: Pick<OwnTaker, 'whoseIs'>; store: Pick<StoreLine, 'ask'>; on: string };
/** `conversations`: the names of the one that asks. */
type Asks = { conversations: { source: string; place: string }[]; zone: string; question: unknown };

/** Asks the archive for an agent. The area is that of its conversation, and what this end cannot find out it says itself. */
export async function ask({ clock, taker, store, on }: Ports, { conversations, zone, question }: Asks): Promise<Answer> {
  const whose = await taker.whoseIs(conversations.map(({ place }) => place));
  if (whose === 'away') return nobody({ reason: 'failed', here: true }, zone);
  const { area, mayRead, refused, isNew, isUnread, away } = whose;
  if (area === undefined) return nobody({ reason: 'area-unknown', ...isNew ? { isNew } : {}, ...isUnread ? { isUnread } : {} }, zone);
  // The words of a question belong to the area too, so they leave this computer only when the store has said that it may be read from here.
  if (mayRead === false) return nobody({ reason: 'not-allowed', area }, zone);
  if (mayRead === undefined) return nobody(refused && refused.said !== 'answered' ? why(refused, on) : away === undefined ? { reason: 'area-unknown', isNew: true } : { reason: 'store-away', since: away }, zone);
  const heard = await store.ask({ area, conversations, zone, day: dayIn(clock.now(), zone), question });
  return heard.said === 'answered' ? heard.answer : nobody(why(heard, on, away), zone);
}
