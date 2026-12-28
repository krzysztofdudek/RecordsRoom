import { ITS_OWN, type Card } from './card.ts';

/** One thing that a card lets a computer do in an area. With a `kind` it brings that one alone, because `sources` names it. `because` and `since` are the words of a card for one that reads and does not work there. They decide nothing. */
export type Right = { readonly area: string; readonly computer: string; readonly may: 'read' | 'bring'; readonly kind?: string; readonly because?: string; readonly since?: string };

const signOf = ({ area, computer, may, kind }: Right) => JSON.stringify([area, computer, may, kind]);
const signsOf = (rights: readonly Right[]) => new Set(rights.map(signOf));

/** What a card gives. A kind that `sources` names on two computers comes from neither, and one that each computer brings for itself is only narrowed there. */
function rightsOf({ name: area, read_by, archive_also_read_by = [], agents_on, sources }: Card): Right[] {
  const alone = sources.filter(({ kind, on }) => !ITS_OWN.has(kind) && sources.every((one) => one.kind !== kind || one.on === on));
  const all: Right[] = [
    ...archive_also_read_by.map((one) => ({ area, may: 'read' as const, ...one })),
    // The person is never a computer, and `read_by` names them.
    ...read_by.filter((one) => one !== 'owner').map((computer) => ({ area, computer, may: 'read' as const })),
    ...agents_on.map((computer) => ({ area, computer, may: 'bring' as const })),
    ...alone.map(({ kind, on }) => ({ area, computer: on, may: 'bring' as const, kind })),
  ];
  return [...new Map(all.map((one) => [signOf(one), one])).values()];
}

/** Those of `rights` that stand in `among` too. */
export function bothOf(rights: readonly Right[], among: readonly Right[]): Right[] {
  const signs = signsOf(among);
  return rights.filter((one) => signs.has(signOf(one)));
}

/**
 * The cards as they count, with nothing on them that is not in `kept`, and what they give beside that. Without `kept` they count as they are.
 * What a card takes away goes out of `kept`. The rights in an area without a card that can be read stay there, and open nothing meanwhile.
 */
export function counting(read: readonly Card[], kept?: readonly Right[]): { cards: Card[]; waits: Right[]; kept: Right[] } {
  const given = read.flatMap(rightsOf);
  const before = kept ?? given;
  const signs = signsOf(before);
  const waits = given.filter((one) => !signs.has(signOf(one)));
  const waiting = signsOf(waits);
  const isWaiting = (area: string, computer: string, may: Right['may'], kind?: string) => waiting.has(signOf({ area, computer, may, ...kind === undefined ? {} : { kind } }));
  const areas = new Set(read.map(({ name }) => name));
  return {
    cards: read.map(({ archive_also_read_by: others, ...card }) => ({
      ...card,
      ...others ? { archive_also_read_by: others.filter(({ computer }) => !isWaiting(card.name, computer, 'read')) } : {},
      read_by: card.read_by.filter((one) => !isWaiting(card.name, one, 'read')),
      agents_on: card.agents_on.filter((one) => !isWaiting(card.name, one, 'bring')),
      sources: card.sources.filter(({ kind, on }) => !isWaiting(card.name, on, 'bring', kind)),
    })),
    waits,
    kept: [...bothOf(before, given), ...before.filter(({ area }) => !areas.has(area))],
  };
}
