import type { Right, Staying } from '../../areas/offers.ts';

/** Whatever somebody else wrote, a title, a name and an id too. Only the fence takes it out. */
export type Outside = { readonly outside: string };

/**
 * Why nobody could look. `done`: so many percent of the index are made. `given`: the conversation went to another area. `isNew`: the taker there has just started.
 * `on`: the store there is the older one. `here`: the asker's own computer does not answer.
 */
export type Reason =
  | { reason: 'store-away'; since?: string }
  | { reason: 'late' | 'no-key' | 'not-noted' | 'not-set-up' | 'broken' }
  | { reason: 'no-index'; done: number }
  | { reason: 'area-unknown'; given?: true; isNew?: true; isUnread?: true }
  | { reason: 'not-allowed'; area: string }
  | { reason: 'key-taken-back'; at: string }
  | { reason: 'too-old'; on?: string }
  | { reason: 'failed'; here?: true };

/** Why an answer looked at a part only. `from`: the day from which on the index knows everything. `week`: its Monday. `filling`: its first look is not over. `older-coming`: what an older archive has is not all here, or not searched yet. `noRoom`: the index has no room on its disk. */
export type Gap =
  | { reason: 'not-brought'; computer: string; since: string }
  | { reason: 't3-unread'; computer: string; since?: string; changed?: true }
  | { reason: 'filling'; computer: string }
  | { reason: 'not-searched-yet'; since: string; noRoom?: true }
  | { reason: 'index-again'; from: string }
  | { reason: 'damaged'; week: string }
  | { reason: 'older-coming'; name?: string };
/** What an answer says although it looked through. `things` could not be read, and those that `wait` are still on their computer. `inDoubt`: nobody knows whose something there is. */
export type Note =
  | { note: 'away'; computer: string; since: string }
  | { note: 'common-word'; word: string }
  | { note: 'little-word'; words: string[] }
  | { note: 'left-out'; things: number }
  | { note: 'left-out'; computer: string; wait: number }
  | { note: 'left-out'; computer: string; inDoubt: true };

/** How far somebody looked: everything up to `upTo`, but for the gaps. */
export type Reach = { looked: 'through' | 'part'; area: string; upTo: string; gaps: Gap[]; notes: Note[] };
/** `kind`: what it stands in, `with` which agent's program if it is a conversation. `without`: the words that it does not have. */
export type Result = {
  key: string; kind: 'conversation' | 'workspace' | 'document' | 'other'; with?: string; source: string; who: string; name?: Outside; at: string; computer: string;
  back?: true; title: Outside; text: Outside; before?: true; after?: true; without: string[];
  /** By what its source knows it. */
  place?: Outside; id?: Outside; names?: Outside[]; project?: Outside;
};
/** `leftNothing`: the filters without which something would stand there, and `filters` all that were asked for. */
export type Finding = { words: string[]; filters: Record<string, string>; leftNothing: string[]; results: Result[]; more: boolean; limit: number };

/** One entry of a page. `who` wrote it, by `name` when that is known. `did` is what an agent did, with `about` what. `on`: it goes on from the page before. */
export type Entry = { key: string; at: string; who: string; name?: string | Outside; did?: string; about?: Outside; back?: true; on?: true; text?: Outside };
/** What a text lacks. `first` and `last`: so many `letters` of it were kept. `middle`: so many are gone. `named`: there was a file with all of it. */
export type Lacks = { how: 'first' | 'last' | 'middle'; letters: number; named?: true };
/**
 * A part of one thing. `first`, `last` and `of` count its entries, and `asked` is how many before the opened one were asked for. `next` opens
 * the rest. `keys`: all that is shown here.
 */
export type Page = {
  key: string; opened: string; kind: Result['kind']; with?: string; source: string; computer: string; title: Outside;
  from: string; to: string; first: number; last: number; of: number; asked: number; next?: string; keys: string[]; entries: Entry[];
};

/** What stands beside the areas, and the archive cannot go on without: what it noted of itself, and what the person ordered. */
export type Own = 'state' | 'orders';
/** Why a copy failed. `away`: the folder that somebody named for the copies is not there. */
export type NoCopy = 'full' | 'failed' | 'away';
/** So many things that a copy lacks: those that this computer brought, said in that month, or without the two files that things name. Without a name no card names the area any more. `apart`: they are kept apart in it. */
export type Missing = { area?: string; apart?: true; computer?: string; month?: string; things: number };
/** The copies on the store's own disk. `at`: the one that counts, by the moment it was begun. `lacks`: the last one has so many things less than it, and waits. `back`: the archive goes back to the copy of a moment, `at` which moment that was asked for, failed or was done, and `only` these files of its own. `unread`: the weeks, by their Mondays, of which only the copy is whole. `lost`: the weeks of which a part is whole in neither, and how many files of another kind. */
export type Copies = { at?: string; failed?: { at: string; why: NoCopy }; lacks?: { at: string; before: string; things: number }; back?: { to: string; at: string; how: 'asked' | 'done' | 'damaged' | NoCopy; only?: Own[] }; unread: string[]; lost?: { weeks: string[]; others: number } };

/** Each computer with a key, the areas that it brings for, and `at` which moment it spoke last. `stays`: so many conversations stay there, by the reason. `waits`: what the cards newly give, which counts once the person said yes. A store of an earlier release does not say it. `setAnew`: since then another passphrase holds than the first one. `noRoom`: the index has none on its disk. */
export type State = { on: string; computers: { name: string; areas: string[]; at?: string; stays?: Staying[] }[]; waits?: Right[]; setAnew?: string; copies?: Copies; noRoom?: true };
/**
 * What came of a word of the person. `on`: the store's own computer. `added`: the computer with this name may come, `key` is what the
 * store shows of its own one, and `at` where others reach it, if they do. The cards let it bring into some areas, and read some, and what `waits` counts not yet.
 * `lacks`: what the copy that waits does not have, and the one `before` it has. `accepted`: it counts now.
 * `broken`: these files of the archive cannot be read, and the copy from this moment has them, when there is one.
 * `may go back`: the archive can go back to this copy, or `only` these files of it, and these computers bring what came later. `no such copy`: the one there is has another moment.
 * `allowed`: these rights count now, of those that the person was shown.
 * `whose`: the things of an older archive have the areas that the person said. `not whose`: one of these may not go there, and nothing was noted.
 * `lists may begin`: the store hears it from the writer, and starts their program, which reads up to this number. `lists under way`: ask again. `lists`: they stand there, or the lines say why not.
 */
export type Ordered =
  | { ordered: 'asks for a first one'; isEmpty: boolean }
  | { ordered: 'asks for the passphrase'; on: string; waits?: true }
  | { ordered: 'begun' | 'set anew' | 'wrong' | 'nothing typed' | 'chosen already' }
  | { ordered: 'wait'; computer: string; until: string }
  | { ordered: 'not here'; on: string; isFirst: boolean }
  | { ordered: 'added'; name: string; on: string; at?: string; key: string; brings: string[]; reads: string[]; waits: Right[] }
  | { ordered: 'allowed'; on: string; rights: Right[] }
  | { ordered: 'lacks'; on: string; at: string; before: string; missing: Missing[] }
  | { ordered: 'accepted'; at: string }
  | { ordered: 'not accepted'; on: string; why: NoCopy }
  | { ordered: 'whose' }
  | { ordered: 'not whose'; on: string; computer: string; area: string }
  | { ordered: 'no copy waits' }
  | { ordered: 'broken'; on: string; files: Own[]; at?: string }
  | { ordered: 'may go back'; on: string; at: string; brings: string[]; only?: Own[] }
  | { ordered: 'goes back'; at: string; only?: Own[] }
  | { ordered: 'no such copy'; on: string; at?: string }
  | { ordered: 'no whole key' }
  | { ordered: 'lists may begin'; upTo: number }
  | { ordered: 'lists under way' | 'other lists under way' }
  | { ordered: 'lists there'; on: string }
  | { ordered: 'lists'; isWhole: boolean; lines: string[] }
  | { ordered: 'this computer' | 'add there'; on: string; name: string }
  | { ordered: 'another key'; on: string; name: string; key: string }
  | { ordered: 'another name'; on: string; name: string; before: string; key: string }
  | { ordered: 'key ended'; name: string; ended: string }
  | { ordered: 'state' } & State;
