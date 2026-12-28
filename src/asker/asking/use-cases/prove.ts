import { unanswered, type Ordered } from '../../../both/answers/offers.ts';
import type { Order, StoreLine } from '../../../both/line/offers.ts';
import { why } from '../domain/why.ts';
import type { Terminal } from '../ports/terminal.ts';
import type { Done } from './order.ts';

/** `store` is the line to the store, and `on` the computer on which that is. */
type Ports = { terminal: Terminal; store: Pick<StoreLine, 'order'>; on: string; zone: string };
export type Told = (Ordered | { ordered?: never }) & { lines: string[] };

const tells = async ({ store, on, zone }: Ports, order: Order): Promise<Told> => {
  const heard = await store.order(order);
  return heard.said === 'answered' ? heard.answer as Ordered & { lines: string[] } : unanswered(why(heard, on), zone);
};

/** Asks for the passphrase until it is the right one, and gives what came of the order, or nothing when nobody typed it. `before` says whether the order may still go. */
export async function prove(ports: Ports, order: Order, before: () => Promise<Done | undefined> = async () => undefined): Promise<Told | Done | undefined> {
  for (;;) {
    const proof = await ports.terminal.asksHidden(`Passphrase for ${ports.on}:`);
    if (!proof?.trim()) return undefined;
    const no = await before();
    if (no) return no;
    const said = await tells(ports, { ...order, proof });
    if (said.ordered !== 'wrong') return said;
    ports.terminal.shows(said.lines);
  }
}

/** Lets the person in, as the state does, or says why not. */
export async function letIn(ports: Ports): Promise<Done | undefined> {
  const first = await tells(ports, { order: 'open', zone: ports.zone });
  if (first.ordered === 'asks for a first one') return { came: 'person', lines: ['Nobody has chosen a passphrase for this archive yet. Choose it first: records open'] };
  const said = first.ordered === 'asks for the passphrase' ? await prove(ports, { order: 'open', zone: ports.zone }) : first;
  if (!said) return { came: 'not-done', lines: [] };
  if ('came' in said || said.ordered === 'state') return 'came' in said ? said : undefined;
  return { came: said.ordered === 'not here' ? 'person' : 'not-done', lines: said.lines };
}
