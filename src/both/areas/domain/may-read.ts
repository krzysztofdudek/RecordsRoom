import { fault } from '../../faults/offers.ts';
import { fieldsOf } from '../../json.ts';
import { cardFrom, ITS_OWN, KINDS, type Card } from './card.ts';

// A leave is an empty object. What it allows stands only here, so whatever this file did not make allows nothing,
// however it was made and whatever the type check took it for.
declare const READ: unique symbol;
declare const BRING: unique symbol;
export type MayRead = { readonly [READ]: true };
export type MayBring = { readonly [BRING]: true };
const reads = new WeakMap<object, string>();
const brings = new WeakMap<object, string>();

function leaveFor(given: WeakMap<object, string>, area: string): object {
  const leave = Object.freeze({});
  given.set(leave, area);
  return leave;
}
function areaIn(given: WeakMap<object, string>, leave: object): string {
  const area = given.get(leave);
  if (area === undefined) throw fault('a leave that the wall did not give');
  return area;
}

/** The area that may be read. */
export const areaOf = (leave: MayRead) => areaIn(reads, leave);
/** The area that may be brought into. */
export const areaBroughtTo = (leave: MayBring) => areaIn(brings, leave);

const cardOf = (cards: readonly Card[], area: string) => cards.find((one) => one.name === area);

/** The two questions of the wall. What nobody allowed is refused, and leave to read is no leave to bring. */
export function mayRead(cards: readonly Card[], computer: string, area: string): MayRead | null {
  // The person is never a computer, and `read_by` names them.
  if (computer === 'owner') return null;
  const card = cardOf(cards, area);
  const allowed = card?.read_by.includes(computer) || card?.archive_also_read_by?.some((one) => one.computer === computer);
  return allowed ? leaveFor(reads, area) as MayRead : null;
}

/** The same for a program that got the card in a line, as something that nobody has vouched for. */
export function mayReadBy(said: unknown, computer: string, area: string): MayRead | null {
  const card = cardFrom({ ...fieldsOf(said), area: 1 }, '');
  return typeof card === 'string' ? null : mayRead([card], computer, area);
}
/** The computers from which something may come into an area, each once. `sources` only narrows what each computer brings for itself, and lets none in. */
export function bringersOf(cards: readonly Card[], area: string): string[] {
  const card = cardOf(cards, area);
  return card ? [...new Set([...card.agents_on, ...card.sources.filter(({ kind }) => !ITS_OWN.has(kind)).map(({ on }) => on)])] : [];
}

/** Conversations and documents come from each computer in `agents_on`, or from the one among them that `sources` names. Anything else comes from the one that `sources` names, and from nobody when it names none or two, or when the kind is unknown. */
export function mayBring(cards: readonly Card[], computer: string, area: string, source: string): MayBring | null {
  const card = cardOf(cards, area);
  if (!card || !KINDS.has(source)) return null;
  const named = card.sources.filter(({ kind }) => kind === source);
  const listed = ITS_OWN.has(source) ? card.agents_on.includes(computer) : named.length > 0;
  return listed && named.every(({ on }) => on === computer) ? leaveFor(brings, area) as MayBring : null;
}
