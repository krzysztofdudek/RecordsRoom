import type { Right } from '../../../both/areas/offers.ts';
import type { Ordered } from '../../../both/answers/offers.ts';
import { shownIn, type Order } from '../../../both/line/offers.ts';
import type { Orders } from '../ports/orders.ts';
import type { Proof } from '../ports/proof.ts';

/** `here` is the store's own computer, `at` where others reach the store, and `shown` what it shows of its key. `rights` tells from the cards what a computer may, and what `waits` for the person. */
type Ports = { orders: Orders; proof: Proof; now(): string; here: string; at?: string; shown: string; rights(computer: string): { brings: string[]; reads: string[]; waits: Right[] } };

/** Lets a computer in. It gets a key and no right, so whoever types on the store's own computer may do it. One name has one key, or a lost computer would go on under the name of the one that took its place. That a key ends or gets another name, and with it other areas, only the person says. */
export async function add({ orders, proof, now, here, at, shown, rights }: Ports, computer: string, { name, key, anew, proof: typed }: Extract<Order, { order: 'add' }>): Promise<Ordered> {
  if (computer !== here) return { ordered: 'add there', on: here, name };
  const its = shownIn(key)?.key;
  if (its === undefined) return { ordered: 'no whole key' };
  const keys = await orders.keys();
  const same = keys.find((one) => one.key === its);
  if (name === here || same?.name === here) return { ordered: 'this computer', on: here, name };
  if (same?.takenBack !== undefined) return { ordered: 'key ended', name, ended: same.takenBack };
  const ends = keys.some((one) => one.name === name && one.key !== its && one.takenBack === undefined);
  const before = same?.name === name ? undefined : same?.name;
  if (ends || before !== undefined) {
    if (!anew) return before === undefined ? { ordered: 'another key', on: here, name, key } : { ordered: 'another name', on: here, name, before, key };
    if (!await proof.chosen()) return { ordered: 'asks for a first one', isEmpty: true };
    if (typed === undefined) return { ordered: 'asks for the passphrase', on: here };
    const said = await proof.of(computer, typed);
    if (typeof said !== 'string') return { ordered: 'wait', computer, until: said.until };
    if (said === 'no') return { ordered: 'wrong' };
  }
  if (ends) await orders.takeBack(name, now());
  await orders.give(name, its);
  return { ordered: 'added', name, on: here, ...at === undefined ? {} : { at }, key: shown, ...rights(name) };
}
