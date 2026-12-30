import { bringersOf, type Card, type Right } from '../../../both/areas/offers.ts';
import type { Copies, Searched, State } from '../../../both/answers/offers.ts';
import type { Reported } from '../../../both/line/offers.ts';

/** `cards` as they count, and `waits`: what they newly give. */
type Known = { on: string; cards: Card[]; waits: Right[]; keys: { name: string; takenBack?: string }[]; heard: Record<string, Reported>; setAnew?: string; copies: Copies; noRoom: boolean; noModel?: string; search?: Searched; elsewhere?: State['elsewhere'] };
/** Each computer that has a key which counts, with the areas for which it brings, when it spoke last, and what stays there. */
export function stateOf({ on, cards, waits, keys, heard, setAnew, copies, noRoom, noModel, search, elsewhere }: Known): State {
  const names = new Set(keys.filter(({ takenBack }) => takenBack === undefined).map(({ name }) => name));
  const computers = [...names].map((name) => {
    const { at, stays } = heard[name] ?? {};
    return { name, areas: cards.filter((card) => bringersOf(cards, card.name).includes(name)).map((card) => card.name), ...at === undefined ? {} : { at }, ...stays ? { stays } : {} };
  });
  return { on, computers, waits, copies, ...setAnew === undefined ? {} : { setAnew }, ...noRoom ? { noRoom } : {}, ...noModel === undefined ? {} : { noModel }, ...search ? { search } : {}, ...elsewhere ? { elsewhere } : {} };
}
