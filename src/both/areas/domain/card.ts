import { fieldsOf, fromJson } from '../../json.ts';

/** What the wall reads of an area's card. House Rules sets the form, and `sources` is a field of the archive's own. */
export type Card = {
  readonly name: string;
  readonly read_by: readonly string[];
  readonly agents_on: readonly string[];
  readonly sources: readonly { readonly kind: string; readonly on: string }[];
  readonly archive_also_read_by?: readonly AlsoReads[];
  readonly shows?: Shows;
  /** The person's own. Every other card is a client's, also one that does not say. */
  readonly isOwn?: true;
  /** A card of the person's own that gets what no card claims. */
  readonly takesTheRest?: true;
  /** It stood here once and was taken away. */
  readonly isGone?: true;
};
/** A computer that may read the archive of the area and does not work for it, with the reason and the day that the card gives. */
export type AlsoReads = { readonly computer: string; readonly because: string; readonly since: string };
/** By what a thing is known as the area's: `workspace` and `folders` are folders, and `folders` and `repositories` may hold a `*`. */
export type Shows = { readonly workspace: readonly string[]; readonly folders: readonly string[]; readonly repositories: readonly string[]; readonly words: readonly string[]; readonly computers: readonly string[] };
/** Why a file gives no card. */
export type Why = 'torn' | 'newer form' | 'wrong field' | 'not readable' | 'two cards for one area' | 'a name nobody has' | 'not the same in both';
/**
 * The cards of one computer, each file that cannot be read as one, with the area it shuts, and each kind in `sources`
 * that this release does not know. Such a kind shuts nothing: nobody brings it, and the rest of its card holds.
 */
export type Cards = { cards: Card[]; unread: { file: string; area: string; why: Why }[]; unknown: { file: string; area: string; kind: string }[] };

/** What stands in place of a file that could not be opened. A file that holds no JSON stands as `undefined`. */
export const NOT_READABLE: unique symbol = Symbol('a file that could not be opened');

/** What stands in place of a file that lies in both folders of the cards, and not the same to the letter. */
class Two {
  readonly said: unknown[];
  constructor(...said: unknown[]) { this.said = said; }
}
/** The text of each file in a folder of the cards by its name, or nothing for a folder that is there and cannot be listed. */
export type Folder = { readonly path: string; readonly files?: Readonly<Record<string, string | typeof NOT_READABLE>> };

/**
 * The cards of House Rules lie in two folders while somebody moves them. A file counts that stands in one, or the same to the
 * letter in both. Beside a folder that cannot be listed no card counts, because nobody can tell whether it says something else.
 */
export function filesOfBoth(folders: readonly Folder[]): Record<string, unknown> {
  const all: Record<string, unknown> = {};
  const isShut = folders.some(({ files }) => !files);
  for (const { path, files } of folders) if (!files) all[`${path}/*.json`] = NOT_READABLE;
  for (const file of new Set(folders.flatMap(({ files = {} }) => Object.keys(files)))) {
    const texts = [...new Set(folders.flatMap(({ files = {} }) => files[file] ?? []))];
    const said = [...texts.map((text) => text === NOT_READABLE ? text : fromJson(text)), ...isShut ? [NOT_READABLE] : []];
    all[file] = said.length === 1 ? said[0] : new Two(...said);
  }
  return all;
}

const HERE = 'this computer';
const OWNER = 'owner';
/** What each computer brings for itself. All else comes from the one computer that `sources` names. */
export const ITS_OWN: ReadonlySet<string> = new Set(['claude-code', 'codex', 'copilot', 't3', 'documents', 'collection', 'front-desk']);
export const KINDS: ReadonlySet<string> = new Set([...ITS_OWN, 'workspace', 'teams', 'mail', 'calendar', 'meetings', 'assistant', 'older']);

const isName = (said: unknown): said is string => typeof said === 'string' && said !== '';
const isSource = (said: unknown): said is { kind: string; on: string } => isName(fieldsOf(said).kind) && isName(fieldsOf(said).on);
const isDay = (said: unknown) => isName(said) && /^\d{4}-\d\d-\d\d$/.test(said) && new Date(`${said}T00:00:00Z`).toJSON()?.startsWith(said) === true;
/** A word that is not known here, such as `until`, may take something back. */
function isAlsoReads(said: unknown): said is AlsoReads {
  const { computer, because, since, ...more } = fieldsOf(said);
  return isName(computer) && isName(because) && because.trim() !== '' && isDay(since) && !Object.keys(more).length;
}
/** A list that is not there is empty. One of another form is no list: half a `sources` would widen who may bring. */
function listOf<T>(said: unknown, is: (one: unknown) => one is T): T[] | null {
  if (said === undefined) return [];
  return Array.isArray(said) && said.every(is) ? said : null;
}

/** What stands under `recognise`, or null when it has another form. A word that is not known there may shut something out. */
function showsFrom(recognise: unknown, folder: unknown): Shows | null {
  if (recognise !== undefined && (typeof recognise !== 'object' || recognise === null || Array.isArray(recognise))) return null;
  const { folders, repositories, words, computers, ...more } = fieldsOf(recognise);
  const [workspace, ...lists] = [folder === undefined ? [] : [folder], folders, repositories, words, computers].map((one) => listOf(one, isName));
  const [places, addresses, names, on] = lists;
  return workspace && places && addresses && names && on && !Object.keys(more).length ? { workspace, folders: places, repositories: addresses, words: names, computers: on } : null;
}

/** Whether a file in the folder of the cards is one. It is called `<name>.json`. One that only holds `.json`, as `Studio.json.txt`, was meant as a card and is none that can be read. */
export const isCard = (file: string) => /\.json/i.test(file);

/** One card, or why there is none. `here` is the computer it lies on. */
export function cardFrom(said: unknown, here: string): Card | Why {
  if (said === NOT_READABLE) return 'not readable';
  if (said === undefined) return 'torn';
  const { area, name, kind, read_by, archive_also_read_by, agents_on, sources, recognise, workspace_folder, takes_the_rest } = fieldsOf(said);
  if (typeof area === 'number' && area > 1) return 'newer form';
  const [readers, agents, from] = [listOf(read_by, isName), listOf(agents_on, isName), listOf(sources, isSource)];
  const others = listOf(archive_also_read_by, isAlsoReads);
  const shows = showsFrom(recognise, workspace_folder);
  if (area !== 1 || !isName(name) || !readers || !agents || !from || !others || !shows) return 'wrong field';
  if (name === OWNER || name === HERE || readers.includes(HERE) || agents.includes(OWNER) || from.some(({ on }) => on === OWNER) || others.some(({ computer }) => computer === OWNER || computer === HERE)) return 'a name nobody has';
  const computer = (one: string) => one === HERE ? here : one;
  return {
    name,
    agents_on: agents.map(computer),
    read_by: agents.includes(HERE) ? [...readers, here] : readers,
    sources: from.map(({ kind, on }) => ({ kind, on: computer(on) })),
    ...others.length ? { archive_also_read_by: others } : {},
    ...kind === 'own' ? { isOwn: true } : {},
    ...kind === 'own' && takes_the_rest === true ? { takesTheRest: true } : {},
    ...recognise === undefined && workspace_folder === undefined ? {} : { shows: { ...shows, computers: shows.computers.map(computer) } },
  };
}

/**
 * A file that gives no card shuts its own area, also when a good one names it too, and says nothing about the others. The
 * area is the one it names, else the one its file is named after. Only two cards that can both be read are told as two.
 */
export function cardsFrom(files: Record<string, unknown>, here: string): Cards {
  const all = Object.entries(files).filter(([file]) => isCard(file)).flatMap(([file, text]) => {
    const said = file.endsWith('.json') ? text : NOT_READABLE;
    const areaIn = (one: unknown) => {
      const { name } = fieldsOf(one);
      return isName(name) ? name : file.replace(/\.json$/, '');
    };
    if (!(said instanceof Two)) return [{ file, area: areaIn(said), card: cardFrom(said, here) }];
    // It may have been given to another area in one of the two, so it shuts both.
    return [...new Set(said.said.map(areaIn))].map((area) => ({ file, area, card: said.said.includes(NOT_READABLE) ? 'not readable' as const : 'not the same in both' as const }));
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
