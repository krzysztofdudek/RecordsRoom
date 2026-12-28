import { nobody } from '../../both/answers/offers.ts';
import type { Answer } from '../../both/line/offers.ts';
import { ask, type Caller } from '../asking/offers.ts';

type Ports = Parameters<typeof ask>[0] & { caller: Caller; zone: string };

/** What `records` answers to whoever types it. A terminal without an agent names no conversation, and then the taker knows whether there is only one area here. An agent that cannot say where it works is never given one by guess. */
export const makeRecords = ({ caller, zone, ...ports }: Ports) => async (question: object): Promise<Answer> => {
  const who = await caller.who();
  if (who === 'an agent') return nobody({ reason: 'area-unknown' }, zone);
  return ask(ports, { conversations: who === "nobody's" ? [] : who.conversations, zone, question });
};
