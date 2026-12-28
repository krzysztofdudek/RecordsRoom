import type { Ordered } from '../../../both/answers/offers.ts';
import type { ListsAsked } from '../../../both/line/offers.ts';
import type { Proof } from '../ports/proof.ts';
import { refusal } from './order.ts';

/** Whether this computer may have the lists of an older archive written, which go over all areas. An agent may, on the store's own computer. What is kept apart only the person gets. */
export async function mayList(ports: { proof: Proof; here: string }, computer: string, { withApart, proof }: ListsAsked & { proof?: string }, upTo: number): Promise<Ordered> {
  if (computer !== ports.here) return { ordered: 'lists there', on: ports.here };
  const not = withApart ? await refusal(ports, computer, proof) : undefined;
  return not ?? { ordered: 'lists may begin', upTo };
}
