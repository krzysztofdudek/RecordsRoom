import type { Right } from '../../../both/areas/offers.ts';
import type { Ordered, State } from '../../../both/answers/offers.ts';
import type { Areas, Means, ModelIs, Order } from '../../../both/line/offers.ts';
import type { Proof } from '../ports/proof.ts';

/** `accept` says what the copy that waits lacks, and lets the one of a moment count, and `restore` does the same for going back to one. `here` is the store's own computer. `isEmpty`: nothing has come in yet. `model`: how the store has the one for the search by meaning, and nothing where the release has no program for it. `allow` lets these rights count, and gives back those that a card still gives. */
type Ports = { proof: Proof; here: string; isEmpty(): Promise<boolean>; state(setAnew?: string): Promise<State>; allow(rights: Right[]): Promise<Right[]>; whose(areas: Areas): Promise<Ordered>; accept(at?: string): Promise<Ordered>; restore(copy: string, at?: string): Promise<Ordered>; means(means: Means): Promise<void>; model?: ModelIs };

/** Whether the person has something to do that the state tells. */
const waitsIn = ({ waits = [], copies, noRoom, noModel }: State) => Boolean(noRoom) || noModel !== undefined || waits.length > 0 || Boolean(copies && (copies.lacks || copies.failed || copies.unread.length));

/** What somebody hears who typed no passphrase, or a wrong one. Nothing when it is the person. */
export async function refusal({ proof, here }: Pick<Ports, 'proof' | 'here'>, computer: string, shown?: string): Promise<Ordered | undefined> {
  if (shown === undefined) return { ordered: 'asks for the passphrase', on: here };
  const said = await proof.of(computer, shown);
  if (typeof said !== 'string') return { ordered: 'wait', computer, until: said.until };
  return said === 'no' ? { ordered: 'wrong' } : undefined;
}

/** Without the yes it says what would be done. A file is looked at before anything is noted, and only the store can do that. */
async function mean({ here, means: keep, model }: Pick<Ports, 'here' | 'means' | 'model'>, computer: string, { means, file, yes }: Extract<Order, { order: 'meaning' }>): Promise<Ordered> {
  if (!model) return { ordered: 'no meaning', on: here };
  if (file !== undefined && computer !== here) return { ordered: 'model there', on: here };
  if (!yes) return { ordered: 'may mean', on: here, means, ...file !== undefined ? { file } : means !== 'off' && !model.isHere ? { fetches: true } : {} };
  if (file !== undefined) return { ordered: 'model may come', on: here };
  await keep(means);
  return { ordered: 'means', on: here, means };
}

/** A word of the person, from the computer whose key it came with. Whoever types on the store's own computer could open the files anyway, so there a new passphrase needs no old one. */
export async function order({ proof, here, isEmpty, state, allow, whose, accept, restore, means, model }: Ports, computer: string, order: Exclude<Order, { order: 'add' | 'older lists' }>): Promise<Ordered> {
  const { order: word, proof: shown } = order;
  const chosen = await proof.chosen();
  const isAnother = word === 'open' || word === 'allow' || word === 'whose' || word === 'accept' || word === 'restore' || word === 'meaning';
  if (isAnother && chosen) {
    const not = await refusal({ proof, here }, computer, shown);
    if (not) return not.ordered === 'asks for the passphrase' && word === 'open' && computer === here && waitsIn(await state()) ? { ...not, waits: true } : not;
    if (word === 'whose') return whose(order.areas);
    if (word === 'meaning') return mean({ here, means, model }, computer, order);
    if (word === 'accept') return accept(order.at);
    if (word === 'restore') return restore(order.copy, order.at);
    return word === 'allow' ? { ordered: 'allowed', on: here, rights: await allow(order.rights) } : { ordered: 'state', ...await state(chosen.isAnew ? chosen.at : undefined) };
  }
  if (computer !== here) return { ordered: 'not here', on: here, isFirst: !chosen };
  if (word === 'choose' && chosen) return { ordered: 'chosen already' };
  if (isAnother || shown === undefined) return { ordered: 'asks for a first one', isEmpty: await isEmpty() };
  if (!shown.trim()) return { ordered: 'nothing typed' };
  await proof.choose(shown);
  return chosen ? { ordered: 'set anew' } : { ordered: 'begun', on: here, ...model && !model.isHere ? { fetches: true } : {} };
}
