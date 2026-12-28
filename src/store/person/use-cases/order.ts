import type { Ordered, State } from '../../../both/answers/offers.ts';
import type { Order } from '../../../both/line/offers.ts';
import type { Proof } from '../ports/proof.ts';

/** `here` is the store's own computer. `isEmpty`: nothing has come in yet. */
type Ports = { proof: Proof; here: string; isEmpty(): Promise<boolean>; state(setAnew?: string): Promise<State> };

/** A word of the person, from the computer whose key it came with. Whoever types on the store's own computer could open the files anyway, so there a new passphrase needs no old one. */
export async function order({ proof, here, isEmpty, state }: Ports, computer: string, { order: word, proof: shown }: Exclude<Order, { order: 'add' }>): Promise<Ordered> {
  const chosen = await proof.chosen();
  if (word === 'open' && chosen) {
    if (shown === undefined) return { ordered: 'asks for the passphrase', on: here };
    const said = await proof.of(computer, shown);
    if (typeof said !== 'string') return { ordered: 'wait', computer, until: said.until };
    return said === 'yes' ? { ordered: 'state', ...await state(chosen.isAnew ? chosen.at : undefined) } : { ordered: 'wrong' };
  }
  if (computer !== here) return { ordered: 'not here', on: here, isFirst: !chosen };
  if (word === 'choose' && chosen) return { ordered: 'chosen already' };
  if (word === 'open' || shown === undefined) return { ordered: 'asks for a first one', isEmpty: await isEmpty() };
  if (!shown.trim()) return { ordered: 'nothing typed' };
  await proof.choose(shown);
  return { ordered: chosen ? 'set anew' : 'begun' };
}
