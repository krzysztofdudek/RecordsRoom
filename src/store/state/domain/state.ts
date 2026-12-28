import { bringersOf, type Card } from '../../../both/areas/offers.ts';
import type { State } from '../../../both/answers/offers.ts';
import type { Reported } from '../../../both/line/offers.ts';

type Known = { on: string; cards: Card[]; keys: { name: string; takenBack?: string }[]; heard: Record<string, Reported>; setAnew?: string };
/** Each computer that has a key which counts, with the areas for which it brings, and when it spoke last. */
export function stateOf({ on, cards, keys, heard, setAnew }: Known): State {
  const names = new Set(keys.filter(({ takenBack }) => takenBack === undefined).map(({ name }) => name));
  const computers = [...names].map((name) => {
    const at = heard[name]?.at;
    return { name, areas: cards.filter((card) => bringersOf(cards, card.name).includes(name)).map((card) => card.name), ...at === undefined ? {} : { at } };
  });
  return { on, computers, ...setAnew === undefined ? {} : { setAnew } };
}
