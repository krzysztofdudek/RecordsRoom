import type { Right } from '../../../both/areas/offers.ts';
import { unanswered, type Ordered } from '../../../both/answers/offers.ts';
import type { Order, StoreLine } from '../../../both/line/offers.ts';
import { why } from '../domain/why.ts';
import type { Caller } from '../ports/caller.ts';
import type { Terminal } from '../ports/terminal.ts';

/** `store` is the line to the store, and `on` the computer on which that is. */
type Ports = { caller: Caller; terminal: Terminal; store: Pick<StoreLine, 'order'>; on: string; zone: string };
type Said = Ordered & { lines: string[] };
/** `person`: only they can do this, and in another place. */
export type Done = { came: 'done' | 'not-done' | 'person'; lines: string[] };

const AGENTS: Record<string, string> = { t3: 'T3 Code', 'claude-code': 'Claude Code' };
const DONE = new Set<Ordered['ordered']>(['begun', 'set anew', 'state', 'allowed', 'accepted', 'no copy waits', 'goes back']);
/** What the person types behind `records` for each. */
const TYPES = { open: 'open', passphrase: 'passphrase', accept: 'open copies accept', restore: 'open restore' };

/** Why nobody types a passphrase here, or nothing when somebody can. `types` is what they type in a terminal of their own. */
export async function notHere({ caller, terminal }: Pick<Ports, 'caller' | 'terminal'>, types: string): Promise<Done | undefined> {
  const who = await caller.who();
  if (who !== "nobody's") {
    const program = who === 'an agent' ? undefined : AGENTS[who.conversations.at(-1)!.source];
    return { came: 'person', lines: [`This terminal belongs to ${program ?? "an agent's program"}, and what you see here an agent reads. Open a terminal of your own.`] };
  }
  return terminal.isThere() ? undefined : { came: 'person', lines: [`A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records ${types}`] };
}

/** A word that only the person says. What proves it is typed here, and stands in no line, file or variable. */
export async function order({ caller, terminal, store, on, zone }: Ports, word: keyof typeof TYPES, copy = ''): Promise<Done> {
  const not = await notHere({ caller, terminal }, TYPES[word]);
  if (not) return not;
  const tells = async (order: Order) => {
    const heard = await store.order(order);
    return heard.said === 'answered' ? heard.answer as Said : unanswered(why(heard, on), zone);
  };
  const says = (order: 'open' | 'choose' | 'passphrase' | 'accept' | 'restore', proof?: string) => tells({ ...order === 'restore' ? { order, copy } : { order }, zone, ...proof === undefined ? {} : { proof } });
  /** The passphrase, typed again, is the yes to what was shown, and to nothing that came after it. */
  const asksYes = async (at: string, question: string[], to: { order: 'allow'; rights: Right[] } | { order: 'accept'; at: string } | { order: 'restore'; copy: string; at: string }): Promise<Done> => {
    terminal.shows(['', ...question]);
    for (;;) {
      const typed = await terminal.asksHidden(`Passphrase for ${at}:`);
      if (!typed?.trim()) return { came: 'done', lines: [] };
      const said = await tells({ ...to, zone, proof: typed });
      if (!('ordered' in said) || said.ordered !== 'wrong') return { came: 'ordered' in said && DONE.has(said.ordered) ? 'done' : 'not-done', lines: said.lines };
      terminal.shows(said.lines);
    }
  };
  let said = await says(word);
  let isShown = false;
  while ('ordered' in said) {
    if (said.ordered === 'state' && said.waits?.length) {
      terminal.shows(said.lines);
      return asksYes(said.on, ['If a card gives too much, change the card first.', 'Type the passphrase again to allow all that the cards newly give, or press Enter to leave it:'], { order: 'allow', rights: said.waits });
    }
    if (said.ordered === 'may go back') {
      terminal.shows(said.lines);
      return asksYes(said.on, ['Type the passphrase to go back, or press Enter to leave it:'], { order: 'restore', copy, at: said.at });
    }
    if (said.ordered === 'lacks') {
      terminal.shows(said.lines);
      return asksYes(said.on, ['If it should not be missing, press Enter. The older copy stays then.', 'Type the passphrase again to let the new copy take its place, or press Enter to leave it:'], { order: 'accept', at: said.at });
    }
    const isFirst = said.ordered === 'asks for a first one';
    if (!isFirst && said.ordered !== 'asks for the passphrase') return { came: DONE.has(said.ordered) ? 'done' : said.ordered === 'not here' ? 'person' : 'not-done', lines: said.lines };
    const isNew = isFirst && word === 'passphrase';
    if (!isShown && !isNew) terminal.shows(said.lines);
    isShown = true;
    const typed = await terminal.asksHidden(said.ordered === 'asks for the passphrase' ? `Passphrase for ${said.on}:` : isNew ? 'New passphrase:' : 'Passphrase:');
    if (typed === undefined) return { came: 'not-done', lines: [] };
    const asked = said;
    said = await says(isNew ? 'passphrase' : isFirst ? 'choose' : word === 'accept' || word === 'restore' ? word : 'open', typed);
    if ('ordered' in said && (said.ordered === 'wrong' || said.ordered === 'nothing typed')) {
      terminal.shows(said.lines);
      said = asked;
    }
  }
  return { came: 'not-done', lines: said.lines };
}
