import { fieldsOf } from '../../json.ts';
import type { Card, Cards, Shows } from './card.ts';

/** What is remembered of a client's card: the places by which it names what is the client's, as they are called on this computer. */
export type Client = { name: string; shows: Shows };
const NONE: Shows = { workspace: [], folders: [], repositories: [], words: [], computers: [] };

const isNames = (one: unknown): one is string[] => Array.isArray(one) && one.every((name) => typeof name === 'string');
export const clientsFrom = (said: unknown): Client[] => (Array.isArray(said) ? said : []).flatMap((one): Client[] => {
  const { name, shows } = fieldsOf(one);
  const { workspace, folders, repositories, words, computers } = fieldsOf(shows);
  return typeof name === 'string' && isNames(workspace) && isNames(folders) && isNames(repositories) && isNames(words) && isNames(computers) ? [{ name, shows: { workspace, folders, repositories, words, computers } }] : [];
});

const isThere = ({ cards }: Cards, { name }: Client) => cards.some((one) => one.name === name);
/** The clients whose cards stand here, or stood here and were taken away. */
export const clientsOf = (all: Cards, before: Client[]): Client[] => [
  ...all.cards.filter(({ isOwn }) => !isOwn).map(({ name, shows = NONE }) => ({ name, shows })),
  ...before.filter((one) => !isThere(all, one)),
];
/** A card that was taken away goes on naming its places, so nothing of a client's becomes the person's own by that. Nobody brings for it. A new card of the same name takes its place. */
export const withGone = (all: Cards, clients: Client[]): Cards => ({
  ...all, cards: [...all.cards, ...clients.filter((one) => !isThere(all, one)).map((one): Card => ({ ...one, read_by: [], agents_on: [], sources: [], isGone: true }))],
});
