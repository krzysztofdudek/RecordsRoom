import { entriesOf, entryAt, healthLines, noEntry, notSettled, settledLines, settleLines, waitsLines } from '../../../both/answers/offers.ts';
import type { StoreLine } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import type { Terminal } from '../ports/terminal.ts';
import { notHere, type Done } from './order.ts';
import { letIn, prove } from './prove.ts';

/** `store` is the line to the store, on the computer `on`, and `here` is this one. */
type Ports = { caller: Caller; terminal: Terminal; clock: Clock; taker: OwnTaker; store: Pick<StoreLine, 'order'>; on: string; here: string; zone: string };
/** The word that leaves something here in place of an area. */
const STAY = 'stay';

/** What waits on this computer because nobody knows whose it is, all of it or what has this `number` in the list, and the person's `word` for that: an area, or that it stays here for good. */
export async function waiting(ports: Ports, number?: string, word?: string): Promise<Done> {
  const { caller, terminal, clock, taker, on, here, zone } = ports;
  const not = await notHere({ caller, terminal }, 'open waiting');
  if (not) return not;
  const shut = await letIn(ports);
  if (shut) return shut;
  const own = (one: Parameters<typeof healthLines>[0]): Done => ({ came: 'not-done', lines: healthLines(one, here, on, clock.now(), zone) });
  const all = await taker.whatWaits();
  if (all === 'away') return own({ is: 'broken', why: 'silent' });
  if ('isNew' in all) return own({ is: 'new', why: 'new' });
  const entries = entriesOf(all.waits);
  const entry = number === undefined ? undefined : entryAt(entries, number);
  if (number !== undefined && !entry) return { came: 'not-done', lines: noEntry(number) };
  if (!entry || word === undefined) return { came: 'done', lines: waitsLines(entries, all, { on: here, zone }, entry) };
  const area = word === STAY ? undefined : word;
  const about = { on: here, ...on === here ? {} : { store: on } };
  const lines = area === undefined ? undefined : notSettled(entry, area, all.into, about);
  if (lines) return { came: 'not-done', lines };
  terminal.shows(settleLines(entry, area, clock.now(), { ...about, zone }));
  // The store proves it as for the state, and hears nothing of what it is for.
  const said = await prove(ports, { order: 'open', zone });
  if (!said) return { came: 'done', lines: [] };
  if ('came' in said) return said;
  if (said.ordered !== 'state') return { came: 'not-done', lines: said.lines };
  const settled = await taker.settle({ ids: entry.all.map(({ id }) => id), ...area === undefined ? {} : { area } });
  if (settled === 'away') return own({ is: 'broken', why: 'silent' });
  return { came: settled === 'noted' ? 'done' : 'not-done', lines: settledLines(settled, entry.all.length === 1, area, about) };
}
