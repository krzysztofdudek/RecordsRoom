import { bringersOf, type Card, type Right } from '../../../both/areas/offers.ts';
import type { Copies, State } from '../../../both/answers/offers.ts';
import type { Reported } from '../../../both/line/offers.ts';

/** `cards` as they count, and `waits`: what they newly give. */
type Known = { on: string; cards: Card[]; waits: Right[]; keys: { name: string; takenBack?: string }[]; heard: Record<string, Reported>; setAnew?: string; copies: Copies };
/** Each computer that has a key which counts, with the areas for which it brings, and when it spoke last. */
export function stateOf({ on, cards, waits, keys, heard, setAnew, copies }: Known): State {
  const names = new Set(keys.filter(({ takenBack }) => takenBack === undefined).map(({ name }) => name));
  const computers = [...names].map((name) => {
    const at = heard[name]?.at;
    return { name, areas: cards.filter((card) => bringersOf(cards, card.name).includes(name)).map((card) => card.name), ...at === undefined ? {} : { at } };
  });
  return { on, computers, waits, copies, ...setAnew === undefined ? {} : { setAnew } };
}
