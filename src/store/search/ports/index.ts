import type { Outside } from '../../../both/answers/offers.ts';
import type { Holds, Who } from '../../../both/conversations/offers.ts';
import type { Query, Sieve } from '../domain/question.ts';

/** `who` wrote it, and by which `name` and in which `project` when that is known. `back`: the person took that turn back. `title`: that of the conversation, or the name of the file. `text`: the part of it that has the words asked for, and `before` and `after` say that more stands there. */
export type Shown = { source: string; place: Outside; id: Outside; names: Outside[]; computer: string; at: string; who: Who; name?: Outside; project?: Outside; back?: true; title: Outside; text: Outside; before?: true; after?: true };
/**
 * What is not in the index. `since`: it is being made, and holds everything from that day on. `behind`: more has come in
 * than it has read, and this is when the last came that it has. `damaged`: weeks that cannot be read. `leftOut`: how many
 * things are kept and not searched, or not all that may be said in them, for nobody could read it.
 */
export type Gaps = { since?: string; behind?: string; damaged: string[]; leftOut: number };

/** One state of the index, whatever is written meanwhile. An `id` holds within it. */
export type Look = {
  /** The heaviest first, and of two alike the later. When very many texts have what is asked for, only the latest are weighed, and it is `cut`. */
  match(query: Query, sieve: Sieve, most: number): { ids: number[]; cut: boolean };
  isCommon(query: Query): boolean;
  /** Which of these it has. */
  holds(id: number, queries: Query[]): boolean[];
  conversationOf(id: number): number;
  show(id: number, query: Query): Shown;
  /** The entries of one thing, also those that no search finds. `who`: all that wrote in it, for a copy as its original says. */
  entries(source: string, place: string, id: string): (Omit<Shown, 'who' | 'name' | 'text' | 'before' | 'after'> & { who: Who[]; holds?: Holds; searched: boolean })[];
  gaps(): Gaps;
};
export type Index = {
  /** `no-index`: nothing has been read yet. `failed`: it is damaged, and is made again. */
  look<T extends object>(work: (look: Look) => T): Promise<T | 'no-index' | 'failed'>;
};
