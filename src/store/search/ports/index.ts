import type { Back, Outside } from '../../../both/answers/offers.ts';
import type { Holds, Said, Who } from '../../../both/conversations/offers.ts';
import type { Saying } from '../domain/entry.ts';
import type { Mark, Worded } from '../domain/meaning.ts';
import type { Query, Sieve } from '../domain/question.ts';

/** `number` is that of its piece. `program`: the agent's, in whose conversation it stands. `who` wrote it, and by which `name` and in which `project` when that is known. `back`: the person took that turn back. `title`: that of the conversation, or the name of the file. `text`: the part of it that has the words asked for, and `before` and `after` say that more stands there. */
export type Shown = { number: number; source: string; place: Outside; id: Outside; names: Outside[]; computer: string; at: string; program?: string; who: Who; name?: Outside; project?: Outside; back?: Back; gone?: string; collection?: string; title: Outside; text: Outside; before?: true; after?: true };
/**
 * What it knows of itself. `isWhole`: once nothing was missing. `files`: how far each file of the records is read, without
 * those that were `passed` over because they cannot be read. `leftOut`: so many things are kept and not searched,
 * or not all that may be said in them, for nobody could read it. `lacks`: how many of these lack what, under no name where nobody noted it. `things`: how many places its words have, as long as it is not whole.
 */
export type State = { isWhole: boolean; files: Record<string, number>; passed: string[]; things: number; leftOut: number; lacks: Record<string, number> };
/** A piece of a conversation as it stands now, also one that no search finds. `says`: somebody said something in it. */
export type Stands = { number: number; id: string; at: string; says: boolean; back?: Back; holds?: Holds };

/** What one wrote in a piece. `id` as in a result, and `number` that of its piece. */
export type Turn = { id: number; number: number; who: Who; at: number };
/** What was written in a piece, and in the last one before it that somebody replies to. `asks`: the piece holds the question beside the answer, so that is what was replied to. */
export type Exchange = { its: Turn[]; before: Turn[]; asks?: true };
/** `holding`: for each query the pieces that have it. `newest`: the exchanges in which the person wrote and that may hold them all, the newest first, read as far as somebody goes. Those that surely cannot are left out. `desk`: of these, those of Front Desk alone, read the same way. */
export type Around = { holding: Set<number>[]; newest: Iterable<Exchange>; desk: Iterable<Exchange> };

/** One state of the index, whatever is written meanwhile. An `id` holds within it. */
export type Look = {
  /** The heaviest first, and of two alike the later. When very many texts have what is asked for, only the latest are weighed, and it is `cut`. */
  match(query: Query, sieve: Sieve, most: number): { ids: number[]; cut: boolean };
  isCommon(query: Query): boolean;
  /** However many texts have a word, all of them are in `holding`. `replies`: who wrote what somebody replies to. */
  around(queries: Query[], replies: ReadonlySet<Who>): Around;
  /** The words of one `id`, whole. */
  words(id: number): string;
  /** Which of these texts have what each of the queries asks for. */
  holds(ids: number[], queries: Query[]): Set<number>[];
  conversationOf(id: number): number;
  /** What was said there, when it is a conversation with an agent. */
  saying(id: number): Saying | undefined;
  /** `from`: only what stands there and behind it. */
  show(id: number, query: Query, from?: number): Shown;
  /** All that a search may find of each week, by its Monday. */
  weeks(): Record<string, Mark>;
  /** What the sieve lets through, the earliest day first. */
  places(sieve: Sieve): number[];
  isListed(id: number): boolean;
  /** What of it may be counted for the search by meaning. */
  worded(id: number): Worded;
  /** When it was said, and when it came. */
  timesOf(id: number): { at: string; came: string };
  /** The conversation in which the piece of this number stands, by the `id` that this one has there, and `entries` all of it, in its order, as long as the index is looked into. Nothing when that piece is not in the index. */
  conversation(number: number): { id: string; source: string; computer: string; title: Outside; program?: string; entries(): Stands[] } | undefined;
  /** What each who wrote in this piece said, for a copy as its original says. */
  said(number: number): Said[];
  state(): State;
};
export type Index = {
  /** `no-index`: nothing has been read yet. `failed`: it is damaged, and is made again. */
  look<T extends object>(work: (look: Look) => T): Promise<T | 'no-index' | 'failed'>;
};
