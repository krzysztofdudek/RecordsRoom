import { fieldsOf } from '../../json.ts';

/** What the wall reads of an area's card. House Rules sets the form, and `sources` is a field of the archive's own. */
export type Card = {
  readonly name: string;
  readonly read_by: readonly string[];
  readonly agents_on: readonly string[];
  readonly sources: readonly { readonly kind: string; readonly on: string }[];
};
/** Why a file gives no card. */
export type Why = 'torn' | 'newer form' | 'wrong field' | 'not readable' | 'two cards for one area' | 'a name nobody has';
/**
 * The cards of one computer, each file that cannot be read as one, with the area it shuts, and each kind in `sources`
 * that this release does not know. Such a kind shuts nothing: nobody brings it, and the rest of its card holds.
 */
export type Cards = { cards: Card[]; unread: { file: string; area: string; why: Why }[]; unknown: { file: string; area: string; kind: string }[] };

/** What stands in place of a file that could not be opened. A file that holds no JSON stands as `undefined`. */
export const NOT_READABLE: unique symbol = Symbol('a file that could not be opened');

const HERE = 'this computer';
const OWNER = 'owner';
/** What each computer brings for itself. All else comes from the one computer that `sources` names. */
export const ITS_OWN: ReadonlySet<string> = new Set(['claude-code', 'codex', 'copilot', 't3', 'documents']);
export const KINDS: ReadonlySet<string> = new Set([...ITS_OWN, 'workspace', 'board', 'teams', 'mail', 'calendar', 'meetings', 'assistant', 'older']);

const isName = (said: unknown): said is string => typeof said === 'string' && said !== '';
const isSource = (said: unknown): said is { kind: string; on: string } => isName(fieldsOf(said).kind) && isName(fieldsOf(said).on);
/** A list that is not there is empty. One of another form is no list: half a `sources` would widen who may bring. */
function listOf<T>(said: unknown, is: (one: unknown) => one is T): T[] | null {
  if (said === undefined) return [];
  return Array.isArray(said) && said.every(is) ? said : null;
}

/** One card, or why there is none. `here` is the computer it lies on. */
export function cardFrom(said: unknown, here: string): Card | Why {
  if (said === NOT_READABLE) return 'not readable';
  if (said === undefined) return 'torn';
  const { area, name, read_by, agents_on, sources } = fieldsOf(said);
  if (typeof area === 'number' && area > 1) return 'newer form';
  const [readers, agents, from] = [listOf(read_by, isName), listOf(agents_on, isName), listOf(sources, isSource)];
  if (area !== 1 || !isName(name) || !readers || !agents || !from) return 'wrong field';
  if (name === OWNER || name === HERE || readers.includes(HERE) || agents.includes(OWNER) || from.some(({ on }) => on === OWNER)) return 'a name nobody has';
  const computer = (one: string) => one === HERE ? here : one;
  return {
    name,
    agents_on: agents.map(computer),
    read_by: agents.includes(HERE) ? [...readers, here] : readers,
    sources: from.map(({ kind, on }) => ({ kind, on: computer(on) })),
  };
}

/**
 * A file that gives no card shuts its own area, also when a good one names it too, and says nothing about the others. The
 * area is the one it names, else the one its file is named after. Only two cards that can both be read are told as two.
 */
export function cardsFrom(files: Record<string, unknown>, here: string): Cards {
  const all = Object.entries(files).map(([file, said]) => {
    const { name } = fieldsOf(said);
    return { file, area: isName(name) ? name : file.replace(/\.json$/, ''), card: cardFrom(said, here) };
  });
  const out: Cards = { cards: [], unread: [], unknown: [] };
  for (const { file, area, card } of all) {
    const others = all.filter((one) => one.file !== file && one.area === area);
    if (typeof card === 'string') out.unread.push({ file, area, why: card });
    else if (others.some((one) => typeof one.card !== 'string')) out.unread.push({ file, area, why: 'two cards for one area' });
    else if (!others.length) {
      out.cards.push(card);
      out.unknown.push(...card.sources.filter(({ kind }) => !KINDS.has(kind)).map(({ kind }) => ({ file, area, kind })));
    }
  }
  return out;
}
