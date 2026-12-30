import type { Right } from '../../../both/areas/offers.ts';
import type { Areas, Means, There } from '../../../both/line/offers.ts';

/** `key` is the public half. */
export type Key = { name: string; key: string; takenBack?: string };
/** What the person ordered, so far which computer has which key, and what each may. When a call returns, it is on the disk. */
export type Orders = {
  keys(): Promise<Key[]>;
  /** A key that is there already goes by this name from now on, for somebody may have named its computer anew. */
  give(name: string, key: string): Promise<void>;
  /** Crosses out every key of this computer. None of them counts again, also when it is given once more. */
  takeBack(name: string, at: string): Promise<void>;
  /** What of the cards counts, or nothing before the first day. */
  rights(): Promise<Right[] | undefined>;
  /** In place of all that were kept before. */
  keepRights(rights: Right[]): Promise<void>;
  /** In which areas the things of the older archive on each computer belong, as the person said last. */
  areas(): Promise<Record<string, Areas>>;
  /** Beside what was said before of others there. */
  keepAreas(computer: string, areas: Areas): Promise<void>;
  /** What the person said last of the search by meaning. Until then it is on, at any hour. */
  means(): Promise<Means>;
  keepMeans(means: Means): Promise<void>;
  /** The Ollama that counts new texts, or nothing while the store's own computer does. */
  there(): Promise<There | undefined>;
  keepThere(there: There | undefined): Promise<void>;
};
