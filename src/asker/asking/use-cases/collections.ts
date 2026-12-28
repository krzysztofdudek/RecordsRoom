import { healthLines, nobody } from '../../../both/answers/offers.ts';
import type { CollectionsAsked } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import type { Terminal } from '../ports/terminal.ts';
import { notHere, type Done } from './order.ts';
import { letIn, prove } from './prove.ts';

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

type Opening = Ports & Parameters<typeof letIn>[0] & { terminal: Terminal };

/** What waits for a yes, and with a `name` the yes to that one, which the passphrase proves. */
export async function openCollections(ports: Opening, name?: string): Promise<Done> {
  const not = await notHere(ports, 'open collections');
  if (not) return not;
  const shut = await letIn(ports);
  if (shut) return shut;
  const { terminal, zone } = ports;
  const asks = (does: 'proposals' | 'yes') => collections(ports, { does, ...name === undefined ? {} : { name } });
  const shown = await asks('proposals');
  if (name === undefined || shown.came !== 'done') return shown;
  terminal.shows(shown.lines.slice(0, 1));
  const said = await prove(ports, { order: 'open', zone });
  if (!said) return { came: 'done', lines: [] };
  if ('came' in said) return said;
  return said.ordered === 'state' ? asks('yes') : { came: 'not-done', lines: said.lines };
}
