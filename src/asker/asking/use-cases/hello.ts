import { HELLO } from '../../../both/answers/offers.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnStore } from '../ports/own-store.ts';
import type { OwnTaker } from '../ports/own-taker.ts';

type Ports = { caller: Caller; ownStore: Pick<OwnStore, 'read'>; taker: Pick<OwnTaker, 'whoseIs'> };

/** What the plugin says at the start of a session, or nothing. It asks the taker alone and never the store. `not-done`: no taker answers, and the start says that in its own words. */
export async function hello({ caller, ownStore, taker }: Ports): Promise<{ came: 'done' | 'not-done'; lines: string[] }> {
  const silent = { came: 'done' as const, lines: [] };
  const who = await caller.who();
  if (who === 'an agent' || !await ownStore.read()) return silent;
  const whose = await taker.whoseIs(who === "nobody's" ? [] : who.conversations.map(({ place }) => place));
  if (whose === 'away') return { came: 'not-done', lines: [] };
  // An agent that works for another one asks that one. Without an area, or one that this computer may not read, there is nothing to look in.
  return whose.isHelper || whose.area === undefined || whose.mayRead === false ? silent : { came: 'done', lines: HELLO };
}
