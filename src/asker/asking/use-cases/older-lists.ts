import { unanswered, type Ordered } from '../../../both/answers/offers.ts';
import type { ListsAsked } from '../../../both/line/offers.ts';
import { why } from '../domain/why.ts';
import { notHere, type Done, type Ports } from './order.ts';

/** Has the lists of an older archive written, and comes back when they stand there. `withApart` takes the person and their passphrase, which is said again each time, for whoever may not have them must not hear of them either. */
export async function olderLists({ caller, terminal, store, on, zone }: Omit<Ports, 'ownStore'>, asked: ListsAsked): Promise<Done> {
  const not = asked.withApart && await notHere({ caller, terminal }, 'open older lists <folder>');
  if (not) return not;
  const says = async (proof?: string) => {
    const heard = await store.order({ order: 'older lists', ...asked, zone, ...proof === undefined ? {} : { proof } });
    return heard.said === 'answered' ? heard.answer as Ordered & { lines: string[] } : unanswered(why(heard, on), zone);
  };
  let proof: string | undefined;
  for (;;) {
    const said = await says(proof);
    if (!('ordered' in said)) return { came: 'not-done', lines: said.lines };
    if (said.ordered === 'wrong') terminal.shows(said.lines);
    if (said.ordered === 'asks for the passphrase' || said.ordered === 'wrong') {
      proof = await terminal.asksHidden(`Passphrase for ${on}:`);
      if (proof === undefined) return { came: 'not-done', lines: [] };
    } else if (said.ordered !== 'lists under way') return { came: said.ordered === 'lists' && said.isWhole ? 'done' : 'not-done', lines: said.lines };
  }
}
