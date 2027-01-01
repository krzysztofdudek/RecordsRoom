import type { Right } from '../../../both/areas/offers.ts';
import type { Ordered, State } from '../../../both/answers/offers.ts';
import type { Areas, Means, ModelIs, Order, There } from '../../../both/line/offers.ts';
import { isBare, isModel, ollamaAt } from '../domain/elsewhere.ts';
import type { Proof } from '../ports/proof.ts';

/** Where new texts are counted for the search by meaning. `areas` have a card, and of so many that are `nameless` things lie in the archive without one. `isOff`: that search is switched off. */
type Counts = { areas: string[]; nameless(): Promise<number>; there(): Promise<There | undefined>; isOff(): Promise<boolean>; keep(there: There | undefined): Promise<void> };
/** `accept` says what the copy that waits lacks, and lets the one of a moment count, and `restore` does the same for going back to one. `here` is the store's own computer. `isEmpty`: nothing has come in yet. `model`: how the store has the one for the search by meaning, and nothing where the release has no program for it. `allow` lets these rights count, and gives back those that a card still gives. `begin` is told once, when an archive that holds nothing gets its first passphrase. */
type Ports = { proof: Proof; here: string; isEmpty(): Promise<boolean>; state(setAnew?: string): Promise<State>; allow(rights: Right[]): Promise<Right[]>; whose(areas: Areas): Promise<Ordered>; accept(at?: string): Promise<Ordered>; restore(copy: string, at?: string): Promise<Ordered>; means(means: Means): Promise<void>; begin(): Promise<void>; counts: Counts; model?: ModelIs };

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

/** Without the yes it says what would be done. Only an address in a private network goes without TLS. */
async function count({ here, counts, model }: Pick<Ports, 'here' | 'counts' | 'model'>, { there, yes }: Extract<Order, { order: 'counting' }>): Promise<Ordered> {
  if (!model) return { ordered: 'no meaning', on: here };
  const before = await counts.there();
  const at = there === 'here' ? undefined : ollamaAt(there.address);
  if (there !== 'here' && (typeof at === 'string' || !isModel(there.model))) return { ordered: 'no ollama', address: there.address, model: there.model, why: typeof at === 'string' ? at : 'model' };
  const its = there !== 'here' && typeof at === 'object' ? { ...at, model: there.model } : undefined;
  if (yes) {
    await counts.keep(its);
    return { ordered: 'counts', on: here, ...its ? { there: its } : {} };
  }
  const isOff = await counts.isOff();
  if (!its) return { ordered: 'may count', on: here, ...before ? { before: before.address } : {}, ...isOff ? { isOff } : {} };
  return { ordered: 'may count', on: here, there: its, areas: counts.areas, nameless: await counts.nameless(), ...isBare(its.address) ? { isBare: true } : {}, ...isOff ? { isOff } : {} };
}

/** A word of the person, from the computer whose key it came with. Whoever types on the store's own computer could open the files anyway, so there a new passphrase needs no old one. */
export async function order({ proof, here, isEmpty, state, allow, whose, accept, restore, means, begin, counts, model }: Ports, computer: string, order: Exclude<Order, { order: 'add' | 'older lists' }>): Promise<Ordered> {
  const { order: word, proof: shown } = order;
  const chosen = await proof.chosen();
  const isAnother = word === 'open' || word === 'allow' || word === 'whose' || word === 'accept' || word === 'restore' || word === 'meaning' || word === 'counting';
  if (isAnother && chosen) {
    const not = await refusal({ proof, here }, computer, shown);
    if (not) {
      if (not.ordered !== 'asks for the passphrase' || word !== 'open' || computer !== here) return not;
      const now = await state();
      return { ...not, ...waitsIn(now) ? { waits: true } : {}, ...now.elsewhere ? { elsewhere: now.elsewhere } : {} };
    }
    if (word === 'whose') return whose(order.areas);
    if (word === 'meaning') return mean({ here, means, model }, computer, order);
    if (word === 'counting') return count({ here, counts, model }, order);
    if (word === 'accept') return accept(order.at);
    if (word === 'restore') return restore(order.copy, order.at);
    return word === 'allow' ? { ordered: 'allowed', on: here, rights: await allow(order.rights) } : { ordered: 'state', ...await state(chosen.isAnew ? chosen.at : undefined) };
  }
  if (computer !== here) return { ordered: 'not here', on: here, isFirst: !chosen };
  if (word === 'choose' && chosen) return { ordered: 'chosen already' };
  if (isAnother || shown === undefined) return { ordered: 'asks for a first one', isEmpty: await isEmpty() };
  if (!shown.trim()) return { ordered: 'nothing typed' };
  await proof.choose(shown);
  // A passphrase that was lost makes no archive new.
  if (!chosen && await isEmpty()) await begin();
  return chosen ? { ordered: 'set anew' } : { ordered: 'begun', on: here, ...model && !model.isHere ? { fetches: true } : {} };
}
