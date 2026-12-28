import { healthLines, nobody } from '../../../both/answers/offers.ts';
import type { CollectionsAsked } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import type { Done } from './order.ts';

/** `here` is this computer, and `on` that of the store. */
type Ports = { caller: Caller; taker: Pick<OwnTaker, 'collections'>; clock: Clock; here: string; on: string; zone: string };

/** A terminal without an agent is the person's. An agent that cannot say where it works is given no area by guess. */
export async function collections({ caller, taker, clock, here, on, zone }: Ports, asked: Omit<CollectionsAsked, 'names' | 'isPerson'>): Promise<Done> {
  const who = await caller.who();
  if (who === 'an agent') return { came: 'not-done', lines: nobody({ reason: 'area-unknown' }, zone).lines };
  const isPerson = who === "nobody's";
  const said = await taker.collections({ ...asked, isPerson, names: isPerson ? [] : who.conversations.map(({ place }) => place) });
  return said === 'away' ? { came: 'not-done', lines: healthLines({ is: 'broken', why: 'silent' }, here, on, clock.now(), zone) } : said;
}
