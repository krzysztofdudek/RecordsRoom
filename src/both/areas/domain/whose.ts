import type { Card, Cards, Shows } from './card.ts';

/** Capitals and marks make no difference: a disk may keep a name in another spelling than the one on the card. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const lies = (at: string, folder: string) => at === plain(folder) || at.startsWith(`${plain(folder).replace(/\/$/, '')}/`);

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

/** Whether a card may name a thing by something that nobody looks at here: a repository, or a folder with a star or without its whole way. */
const mayClaim = (card: Card) => Boolean(card.shows?.repositories.length) || placesOf(card).some((one) => one.includes('*') || !one.startsWith('/'));

/**
 * Whose a conversation is that began in a folder with these names. The first line that fits decides, as House Rules sets
 * it: the area's own Workspace, a folder on a card, a word in the name of a folder, and last the only card or the one that
 * names this computer. Two cards on one line are nobody's. `unsure`: beside a card that cannot be read, or that names
 * something nobody looks at here, only what lies in a Workspace is beyond doubt, for all else may be that card's too.
 */
export function whose({ cards, unread }: Cards, here: string, folders: readonly string[] | undefined): { area: string } | 'nobody' | 'unsure' {
  const only = cards.length === 1 && !unread.length;
  // Before a folder is known, a card may still claim it.
  if (!folders) return only ? { area: cards[0]!.name } : 'nobody';
  const at = folders.map(plain);
  const lines: ((card: Card) => boolean)[] = [
    ({ shows = NONE }) => shows.workspace.some((one) => at.some((name) => lies(name, one))),
    ({ shows = NONE }) => shows.folders.some((one) => at.some((name) => lies(name, one))),
    ({ shows = NONE }) => shows.words.some((word) => at.some((name) => name.split('/').some((part) => part.includes(plain(word))))),
    ({ shows = NONE }) => only || shows.computers.includes(here),
  ];
  const line = lines.findIndex((fits) => cards.some(fits));
  const fitting = cards.filter((one) => lines[line]?.(one));
  const card = fitting.length === 1 ? fitting[0] : undefined;
  if (line !== 0 && (unread.length || cards.some((one) => one !== card && mayClaim(one)))) return 'unsure';
  return card ? { area: card.name } : 'nobody';
}
