import { hearsLine, NOT_THERE, OTHER_NOW, proposedLines, TOO_NEW, unanswered, waitingLines, wholeLines, yesLine, type Ordered, type WaitingThere } from '../../../both/answers/offers.ts';
import type { Order, StoreLine } from '../../../both/line/offers.ts';
import type { Chance } from '../../../both/time/offers.ts';
import { linesFrom } from '../domain/older-told.ts';
import { why } from '../domain/why.ts';
import type { Caller } from '../ports/caller.ts';
import type { OwnTaker } from '../ports/own-taker.ts';
import type { Proposal } from '../ports/proposal.ts';
import type { Terminal } from '../ports/terminal.ts';
import { notHere, type Done } from './order.ts';

type Taker = Pick<OwnTaker, 'waits' | 'proposes'>;
/** Nobody can guess it, so no title ends its own quotation. */
const markBy = (chance: Chance) => Buffer.from(chance.bytes(4)).toString('hex');
const notNow = (said: 'away' | { isNew: true }): Done => ({ came: 'not-done', lines: [said === 'away' ? NOT_THERE : TOO_NEW] });

/** What waits in the older archive of this computer for an area, as an agent may read it. */
export async function whoseOlder({ taker, zone, chance }: { taker: Taker; zone: string; chance: Chance }): Promise<Done> {
  const said = await taker.waits(false);
  return said === 'away' || 'isNew' in said ? notNow(said) : { came: 'done', lines: waitingLines(said, zone, markBy(chance)) };
}

/** An agent proposes the areas that stand in this file. Nothing changes by that until the person says yes. */
export async function proposeWhose({ taker, proposal }: { taker: Taker; proposal: Proposal }, path: string): Promise<Done> {
  const file = await proposal.read(path);
  const stays = 'The proposal is as it was.';
  if (file === 'missing') return { came: 'not-done', lines: [`Nothing can be read at ${JSON.stringify(path)}. ${stays}`] };
  if (file === 'too long') return { came: 'not-done', lines: [`The file has more than 1 MiB. ${stays}`] };
  const lines = linesFrom(file.text);
  if ('not' in lines) return { came: 'not-done', lines: proposedLines({ not: { line: lines.not, why: 'form' } }) };
  if (!lines.length) return { came: 'not-done', lines: [`There is no line in the file. ${stays}`] };
  const said = await taker.proposes(lines);
  if (said === 'away' || 'isNew' in said) return notNow(said);
  return { came: 'not' in said ? 'not-done' : 'done', lines: proposedLines(said) };
}

/** `store` is the line to the store, and `on` the computer on which that is. */
type Ports = { caller: Caller; terminal: Terminal; store: Pick<StoreLine, 'order'>; on: string; zone: string; taker: Taker; chance: Chance };
const isSame = (one: WaitingThere, other: WaitingThere) => JSON.stringify(one.proposed) === JSON.stringify(other.proposed);

/** The person looks at all that waits, with what an agent proposed for it, and with `isYes` they say yes to exactly that. */
export async function orderWhose({ caller, terminal, store, on, zone, taker, chance }: Ports, isYes: boolean): Promise<Done> {
  const not = await notHere({ caller, terminal }, `open older whose${isYes ? ' yes' : ''}`);
  if (not) return not;
  const tells = async (order: Order): Promise<(Ordered | { ordered?: never }) & { lines: string[] }> => {
    const heard = await store.order(order);
    return heard.said === 'answered' ? heard.answer as Ordered & { lines: string[] } : unanswered(why(heard, on), zone);
  };
  /** Asks for the passphrase until it is the right one, and gives what came of the order. `before` says whether it may still go. */
  const proves = async (order: Order, before: () => Promise<Done | undefined> = async () => undefined) => {
    for (;;) {
      const proof = await terminal.asksHidden(`Passphrase for ${on}:`);
      if (!proof?.trim()) return undefined;
      const no = await before();
      if (no) return no;
      const said = await tells({ ...order, proof });
      if (said.ordered !== 'wrong') return said;
      terminal.shows(said.lines);
    }
  };
  const first = await tells({ order: 'open', zone });
  if (first.ordered === 'asks for a first one') return { came: 'person', lines: ['Nobody has chosen a passphrase for this archive yet. Choose it first: records open'] };
  const opened = first.ordered === 'asks for the passphrase' ? await proves({ order: 'open', zone }) : first;
  if (!opened) return { came: 'not-done', lines: [] };
  if (!('ordered' in opened) || opened.ordered !== 'state') return { came: 'not-done', lines: opened.lines };

  const shown = await taker.waits(true);
  if (shown === 'away' || 'isNew' in shown) return notNow(shown);
  const lines = wholeLines(shown, zone, markBy(chance));
  if (!isYes || !shown.proposed) return { came: 'done', lines };
  const { areas } = shown.proposed;
  terminal.shows([...lines.slice(0, -1), yesLine(shown), 'Type the passphrase again to say yes to exactly this, or press Enter to leave it:']);
  const said = await proves({ order: 'whose', areas, zone }, async () => {
    const now = await taker.waits(true);
    if (now === 'away' || 'isNew' in now) return notNow(now);
    return isSame(shown, now) ? undefined : { came: 'not-done', lines: [OTHER_NOW] };
  });
  if (!said) return { came: 'done', lines: [] };
  if ('came' in said) return said;
  return said.ordered === 'whose' ? { came: 'done', lines: [hearsLine(shown)] } : { came: 'not-done', lines: said.lines };
}
