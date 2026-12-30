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

/** Why an answer looked at a part only. `from`: the day from which on the index knows everything. `week`: its Monday. `filling`: its first look is not over. `away`: it is not there, and no computer is known to have had everything. `older-coming`: what an older archive has is not all here, or not searched yet. `noRoom`: the index has no room on its disk. `meaning-broken`: the search by meaning does not answer. `meaning-behind`: it knows only what was said `upTo` a moment, or `from` one on, or nothing yet. */
export type Gap =
  | { reason: 'not-brought'; computer: string; since: string }
  | { reason: 't3-unread'; computer: string; since?: string; changed?: true }
  | { reason: 'filling'; computer: string }
  | { reason: 'away'; computer: string; since?: string; isPart?: true }
  | { reason: 'not-searched-yet'; since: string; noRoom?: true }
  | { reason: 'index-again'; from: string }
  | { reason: 'damaged'; week: string }
  | { reason: 'older-coming'; name?: string }
  | { reason: 'meaning-broken' }
  | { reason: 'meaning-behind'; upTo?: string; from?: string };
/** What an answer says although it looked through. `things` could not be read, or not whole, of which so many `lacks` name by their kind, and those that `wait` are still on their computer. `inDoubt`: nobody knows whose something there is. `away`: a computer that is not there. Without `since` nothing was ever heard of it. `upTo`: what was said there later may not all be here. `isPart`: it went before it had brought everything. `meaning-waits`: as `meaning-behind`, while the computer that counts is away. `meaning-hours`: what was said later than `upTo` is counted for the search by meaning when its hours begin `again`. */
export type Note =
  | { note: 'away'; computer: string; since?: string; upTo?: string; isPart?: true }
  | { note: 'common-word'; word: string }
  | { note: 'little-word'; words: string[] }
  | { note: 'left-out'; things: number; lacks?: Record<string, number> }
  | { note: 'left-out'; computer: string; wait: number }
  | { note: 'left-out'; computer: string; inDoubt: true }
  | { note: 'meaning-off' }
  | { note: 'meaning-waits'; upTo?: string; from?: string }
  | { note: 'meaning-hours'; upTo: string; again: string };

/** How far somebody looked: everything up to `upTo`, but for the gaps. */
export type Reach = { looked: 'through' | 'part'; area: string; upTo: string; gaps: Gap[]; notes: Note[] };
/** The person took it back, or for an answer: since when, and whether another one took its place. */
export type Back = true | { at: string; why: 'changed' | 'taken back' };
/** `kind`: what it stands in, `with` which agent's program if it is a conversation. `without`: the words that it does not have. `by`: it was found by its meaning alone. */
export type Result = {
  key: string; kind: 'conversation' | 'workspace' | 'document' | 'collection' | 'other'; with?: string; gone?: string; source: string; who: string; name?: Outside; at: string; computer: string;
  back?: Back; title: Outside; text: Outside; before?: true; after?: true; without: string[]; by?: 'meaning';
  /** By what its source knows it. */
  place?: Outside; id?: Outside; names?: Outside[]; project?: Outside;
};
/** A result of `before-you-ask`. `beforeIt`: what it replies to, by `who` in these words, and by `name` or `with` when that is known. */
export type Quoted = Result & { beforeIt?: { who: string; with?: string; name?: Outside; text: Outside } };
/** `first`: where the person's own words hold all the `words`, the newest of `count`. `stopped`: older ones were not looked at, for `count` was enough or it was `late`, so there may be more. `closest`: what else is near. `also`: what the question says beside them. */
export type Asking = { words: string[]; notLookedFor: string[]; also: string[]; isOneWord: boolean; first: Quoted[]; count: number; stopped?: 'enough' | 'late'; closest: Quoted[] };

/** `leftNothing`: the filters without which something would stand there, and `filters` all that were asked for. */
export type Finding = { words: string[]; filters: Record<string, string>; leftNothing: string[]; results: Result[]; more: boolean; limit: number };

/** One entry of a page. `who` wrote it, by `name` when that is known. `did` is what an agent did, with `about` what. `on`: it goes on from the page before. */
export type Entry = { key: string; at: string; who: string; name?: string | Outside; did?: string; about?: Outside; back?: Back; on?: true; text?: Outside };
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
/** When texts are counted for the search by meaning, or that it is switched off. */
type Means = 'on' | 'off' | { from: string; to: string };
/** The copies on the store's own disk. `at`: the one that counts, by the moment it was begun. `lacks`: the last one has so many things less than it, and waits. `back`: the archive goes back to the copy of a moment, `at` which moment that was asked for, failed or was done, and `only` these files of its own. `unread`: the weeks, by their Mondays, of which only the copy is whole. `lost`: the weeks of which a part is whole in neither, and how many files of another kind. */
export type Copies = { at?: string; failed?: { at: string; why: NoCopy }; lacks?: { at: string; before: string; things: number }; back?: { to: string; at: string; how: 'asked' | 'done' | 'damaged' | NoCopy; only?: Own[] }; unread: string[]; lost?: { weeks: string[]; others: number } };

/** How far the searches have come, the worst over all areas. `words`: up to when what came is found by them, and none when some area has no index yet. `meaning`: up to when it is found by meaning, and `from`: what was said before that moment still waits. `none`: nothing is yet. None when the release has no search by meaning. */
export type Searched = { words?: string; meaning?: 'off' | 'none' | 'broken' | { upTo: string; from?: string } };

/** The Ollama that counts new texts for the search by meaning. It was `seen` last then, has `another` model than the archive or `none` of that name or is too `slow`, and so many texts wait for it. */
export type Elsewhere = { address: string; model: string; seen?: string; is?: 'another' | 'none' | 'slow'; waits: number };
/** Each computer with a key, the areas that it brings for, and `at` which moment it spoke last. `stays`: so many conversations stay there, by the reason. `waits`: what the cards newly give, which counts once the person said yes. A store of an earlier release does not say it. `setAnew`: since then another passphrase holds than the first one. `noRoom`: the index has none on its disk. `noModel`: since then the model for the search by meaning did not come. `elsewhere`: another computer counts new texts. `search`: none when nothing is kept yet. */
export type State = { on: string; computers: { name: string; areas: string[]; at?: string; stays?: Staying[] }[]; waits?: Right[]; setAnew?: string; copies?: Copies; noRoom?: true; noModel?: string; search?: Searched; elsewhere?: Elsewhere };
/**
 * What came of a word of the person. `on`: the store's own computer. `added`: the computer with this name may come, `key` is what the
 * store shows of its own one, and `at` where others reach it, if they do. The cards let it bring into some areas, and read some, and what `waits` counts not yet.
 * `lacks`: what the copy that waits does not have, and the one `before` it has. `accepted`: it counts now.
 * `broken`: these files of the archive cannot be read, and the copy from this moment has them, when there is one.
 * `may go back`: the archive can go back to this copy, or `only` these files of it, and these computers bring what came later. `no such copy`: the one there is has another moment.
 * `allowed`: these rights count now, of those that the person was shown.
 * `whose`: the things of an older archive have the areas that the person said. `not whose`: one of these may not go there, and nothing was noted.
 * `may mean`: this will be done to the search by meaning, `file` with the model that lies there, or `fetches` when it has to come from elsewhere. `means`: it is done. `model may come`: the store hears it from the writer, and looks at the file. `another model`: it is not the one that this release needs, and `no model`: there is none. `model there`: only the store's own computer takes one. `no meaning`: the release there has no program for it. In each of the last four nothing was changed.
 * `may count`: new texts will be counted `there`, or by the store's own computer again, and no longer as `before`. They are of these areas and of so many `nameless` ones. `isBare`: the way there has no TLS. `isOff`: the search by meaning is switched off. `counts`: it is done. `no ollama`: this is none that the archive may use, and nothing was changed.
 * `lists may begin`: the store hears it from the writer, and starts their program, which reads up to this number. `lists under way`: ask again. `lists`: they stand there, or the lines say why not.
 */
export type Ordered =
  | { ordered: 'asks for a first one'; isEmpty: boolean }
  | { ordered: 'asks for the passphrase'; on: string; waits?: true; elsewhere?: Elsewhere }
  | { ordered: 'begun'; on: string; fetches?: true }
  | { ordered: 'set anew' | 'wrong' | 'nothing typed' | 'chosen already' }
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
  | { ordered: 'may mean'; on: string; means: Means; file?: string; fetches?: true }
  | { ordered: 'means'; on: string; means: Means }
  | { ordered: 'may count'; on: string; there?: undefined; before?: string; isOff?: true }
  | { ordered: 'may count'; on: string; there: { address: string; model: string }; areas: string[]; nameless: number; isBare?: true; isOff?: true }
  | { ordered: 'counts'; on: string; there?: { address: string; model: string } }
  | { ordered: 'no ollama'; address: string; model: string; why: 'none' | 'open' | 'model' }
  | { ordered: 'model may come'; on: string }
  | { ordered: 'another model'; file: string; needs: { name: string; sum: string } }
  | { ordered: 'no model'; on: string; file: string; why: 'none' | 'full' }
  | { ordered: 'model there' | 'no meaning'; on: string }
  | { ordered: 'lists may begin'; upTo: number }
  | { ordered: 'lists under way' | 'other lists under way' }
  | { ordered: 'lists there'; on: string }
  | { ordered: 'lists'; isWhole: boolean; lines: string[] }
  | { ordered: 'this computer' | 'add there'; on: string; name: string }
  | { ordered: 'another key'; on: string; name: string; key: string }
  | { ordered: 'another name'; on: string; name: string; before: string; key: string }
  | { ordered: 'key ended'; name: string; ended: string }
  | { ordered: 'state' } & State;
