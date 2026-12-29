import type { Card, Cards, Shows } from './card.ts';
import { comparedBy, names as isNamed, type Found, type Root } from './repository.ts';

/** Capitals and marks make no difference: a disk may keep a name in another spelling than the one on the card. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const bare = (folder: string) => plain(folder).replace(/\/+$/, '');
const lies = (at: string, folder: string) => at === bare(folder) || at.startsWith(`${bare(folder)}/`);
const isInside = (one: string, other: string) => bare(one) !== bare(other) && lies(bare(one), other);

const spelled = (folder: string, home: string) => folder.replace(/\/\*\*$/, '').replace(/^~(?=\/|$)/, home);
const NONE: Shows = { workspace: [], folders: [], repositories: [], words: [], computers: [] };
const placesOf = ({ shows = NONE }: Card) => [...shows.workspace, ...shows.folders];
/** The folders that the cards name, as they are called on this computer. */
export const foldersOn = ({ cards }: Cards, home: string) => cards.flatMap(placesOf).map((one) => spelled(one, home));
/** The cards with each folder under every name that it has on this computer. */
export const withFolders = (all: Cards, home: string, namesOf: (folder: string) => string[]): Cards => {
  const each = (folders: readonly string[]) => folders.flatMap((one) => namesOf(spelled(one, home)));
  return { ...all, cards: all.cards.map((card) => card.shows ? { ...card, shows: { ...card.shows, workspace: each(card.shows.workspace), folders: each(card.shows.folders) } } : card) };
};

/** A folder as a person reads it: `~/sketches`, without the name of the home folder. `homes` are the names that this one has. */
export function toldAs(folder: string, homes: readonly string[]) {
  const home = homes.find((one) => lies(plain(folder), one));
  return home === undefined ? folder : ['~', ...folder.split('/').slice(home.replace(/\/$/, '').split('/').length)].join('/');
}

/** Whether a card may name a thing by something that nobody can look at here: a repository that is not known, or a folder with a star or without its whole way. */
const mayClaim = (card: Card, isKnown: boolean) => !isKnown && Boolean(card.shows?.repositories.length) || placesOf(card).some((one) => one.includes('*') || !one.startsWith('/'));

/** The areas of the clients whose cards name a folder in which this lies, by any of its names. */
export const clientsAt = ({ cards }: Cards, names: readonly string[]) => namersAt(cards.filter((one) => !one.isOwn), names);
const namersAt = (cards: readonly Card[], names: readonly string[]) => cards.filter((one) => placesOf(one).some((place) => names.some((name) => lies(plain(name), place)))).map(({ name }) => name);

/** The areas of the cards that take the rest. It counts when there is one. */
export const takersOfRest = ({ cards }: Cards) => cards.filter(({ takesTheRest, isGone }) => takesTheRest && !isGone).map(({ name }) => name);
/** Where what waits goes when a card takes the rest: of a folder that is gone and that one card names, to that one. */
export const restAt = ({ cards }: Cards, names: readonly string[], rest: string) => {
  const its = namersAt(cards, names);
  return its.length === 1 ? its[0]! : rest;
};

/** A card, and the places by which it names a folder. */
type Named = { card: Card; places: string[] };
/** Of two cards that name a place, the one of a client whose place lies inside that of the person's own. So a mistake keeps something in, and lets nothing out. */
function narrower(all: Named[]): Card | undefined {
  const [client, own] = [all.find(({ card }) => !card.isOwn), all.find(({ card }) => card.isOwn)];
  return all.length === 2 && client && own && own.places.every((one) => client.places.some((its) => isInside(its, one))) ? client.card : undefined;
}

/** What one place says: the line that fits first, as House Rules sets them, and whose it is by that. `by`: the areas of the cards that name it there. */
type Says = { line: number; by: string[]; said: { area: string } | 'nobody' | 'two cards' | 'unsure' };
const NOTHING = 4;
/**
 * `names`: the names of one place, and `repositories` all in which it lies. A client's card names it by each of them: what stands in a client's repository
 * is the client's, also in one of its own. The person's own card names it by the innermost, and with `isFar` by one further out in which none with an address lies around the place.
 */
function byPlace({ cards, unread }: Cards, here: string, names: readonly string[], repositories: readonly Root[], isKnown: boolean, isSeen: boolean, isFar: boolean): Says {
  const only = cards.filter(({ isGone }) => !isGone).length === 1;
  const at = names.map(plain);
  const isBehind = (root: string) => repositories.some((one) => isInside(one.root, root) && (!isFar || one.addresses.length > 0));
  const placesIn = ({ shows = NONE, isOwn }: Card) => [
    ...shows.folders.filter((one) => at.some((name) => lies(name, one))),
    ...repositories.filter(({ root, addresses }) => addresses.some((one) => isNamed(shows, one)) && !(isOwn && isBehind(root))).map(({ root }) => root),
  ];
  const lines: ((card: Card) => boolean)[] = [
    ({ shows = NONE }) => shows.workspace.some((one) => at.some((name) => lies(name, one))),
    (card) => placesIn(card).length > 0,
    ({ shows = NONE }) => shows.words.some((word) => at.some((name) => name.split('/').some((part) => part.includes(plain(word))))),
    ({ shows = NONE, isGone }) => only && !isGone || shows.computers.includes(here),
  ];
  const line = lines.findIndex((fits) => cards.some(fits));
  const fitting = cards.filter((one) => lines[line]?.(one));
  const card = fitting.length === 1 ? fitting[0] : line === 1 ? narrower(fitting.map((one) => ({ card: one, places: placesIn(one) }))) : undefined;
  // The client's place wins only because one of the person's own, no wider than it, does not count.
  const held = line === 1 && card && !card.isOwn ? repositories.filter(({ root }) => !placesIn(card).some((one) => isInside(one, root))).flatMap(({ addresses }) => cards.filter(({ isOwn, shows }) => isOwn && shows && addresses.some((one) => isNamed(shows, one)))) : [];
  const others = cards.filter((one) => one !== card);
  // Nobody can look at the place, and no card names it, so it may have been a client's.
  const isLost = !isSeen && (line < 0 || line === 3) && others.some(({ isOwn }) => !isOwn);
  const isUnsure = line !== 0 && (unread.length > 0 || isLost || others.some((one) => mayClaim(one, isKnown)));
  return { line: line < 0 ? NOTHING : line, by: [...new Set([...fitting, ...held])].map(({ name }) => name), said: isUnsure ? 'unsure' : card && !held.length ? { area: card.name } : fitting.length ? 'two cards' : 'nobody' };
}

/**
 * Whose a conversation is that began in a folder with these names, the last of them the one where it really stands. The first
 * line that fits decides, as House Rules sets it: the area's own Workspace, a folder or a repository on a card, a word in the
 * name of a folder, and last the only card or the one that names this computer. `two cards` on one line are
 * nobody's, but for what `narrower` says. `unsure`: beside a card that cannot be read, or that names something nobody can look at here, only
 * what lies in a Workspace is beyond doubt, for all else may be that card's too. So is what nobody can look at and no card
 * names, beside a client's card.
 *
 * A name that only leads there says nothing, once it is known where the folder really stands and a card names that place. When
 * none does, one that lies in a client's folder makes it `unsure`. Else each name counts for
 * itself, and of a worktree also its place in the repository that it was made from. When two of them are named by different cards, it is nobody's.
 *
 * A repository of the person's own around another one names only what would else be nobody's or their own. A client's word, or a doubt, comes before it,
 * and a client's folder or repository that wins only by this is claimed by `two cards`.
 */
export const whose = (all: Cards, here: string, folders: readonly string[] | undefined, found: Found) => judge(all, here, folders, found).said;
/** Of a folder that `two cards` claim, the areas of these cards, and of any other none. */
export function claimantsOf(...place: Parameters<typeof whose>) {
  const { said, by } = judge(...place);
  return said === 'two cards' ? by : [];
}

function judge(all: Cards, here: string, folders: readonly string[] | undefined, found: Found): Omit<Says, 'line'> {
  const { cards, unread } = all;
  // Before a folder is known, a card may still claim it.
  if (!folders) return { by: [], said: cards.filter(({ isGone }) => !isGone).length === 1 && !unread.length ? { area: cards.find(({ isGone }) => !isGone)!.name } : 'nobody' };
  const real = folders.at(-1) ?? '';
  const isSeen = found !== 'gone' && found !== 'unknown';
  const { repositories, isKnown } = comparedBy(found, real, cards.flatMap(({ shows }) => shows ?? []));
  const also = isSeen && found !== 'none' ? found.also ?? [] : [];
  const around = (place: string) => repositories.filter(({ root }) => lies(plain(place), root));
  // A repository inside a worktree is not in the other place, and counts there as if it were.
  const moved = (place: string) => around(real).flatMap(({ root, addresses }) => place.endsWith(real.slice(root.length)) ? [{ root: place.slice(0, place.length - real.length + root.length), addresses }] : []);
  const judged = (isFar: boolean): Omit<Says, 'line'> => {
    const [first, ...rest] = [
      ...(isSeen ? [real] : [...new Set(folders)]).map((one) => byPlace(all, here, [one], around(real), isKnown, isSeen, isFar)),
      ...also.map((one) => byPlace(all, here, [one], [...around(one), ...moved(one)], isKnown, isSeen, isFar)),
    ].toSorted((a, b) => a.line - b.line);
    if (!first) return { by: [], said: 'nobody' };
    const isSame = ({ said }: Says) => JSON.stringify(said) === JSON.stringify(first.said);
    const isIn = (card: Card) => !card.isOwn && !(typeof first.said === 'object' && first.said.area === card.name) && placesOf(card).some((place) => folders.some((name) => lies(plain(name), place)));
    if (isSeen && first.line > 1 && cards.some(isIn)) return { by: [], said: 'unsure' };
    const differs = rest.filter((one) => (one.line <= 1 || one.line === first.line) && !isSame(one));
    return differs.length ? { by: [...new Set([first, ...differs].flatMap(({ by }) => by))], said: [first, ...differs].some(({ said }) => said === 'unsure') ? 'unsure' : 'two cards' } : first;
  };
  const near = judged(false);
  const { said } = near;
  const isOwns = typeof said === 'object' && cards.some(({ name, isOwn }) => isOwn && name === said.area);
  return said === 'nobody' || isOwns ? judged(true) : near;
}
