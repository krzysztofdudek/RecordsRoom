import { KINDS, REASONS, type Right, type Staying } from '../../areas/offers.ts';
import { fieldsOf, fromJson } from '../../json.ts';
import { MISSING, written, type FileOf, type FilePart, type Thing } from './lines.ts';

/** The version of the messages that this release speaks, and the oldest one that it takes. */
const VERSION = 1;
const OLDEST = 1;
/** No message is longer, in bytes as it is written. */
export const LONGEST_MESSAGE = 10 * 1024 * 1024;
/** A delivery up to this length always finds room at the store, whatever others send. */
export const FINDS_ROOM = 1024 * 1024;
/** So many things the store takes at once. One of an earlier release takes 100. */
export const MOST_THINGS = 500;
const MOST_NAMES = 100;
/** So many keys of an older archive open one thing: a long meeting has one for each few words. */
const MOST_KEYS = 3000;
/** No file of a thing is longer, in bytes. */
export const LONGEST_FILE = 500 * 1024 * 1024;
/** All but the text of a thing, in signs. */
const LONGEST_FIELD = 4096;
/** How long a message may be on its way, and how long a line may be quiet. */
export const TO_A_MESSAGE = 5 * 60_000;
/** How long a computer waits for an answer once its message has left: longer than the minute for which the writer may stand still before it is started again. */
export const PATIENCE = 2 * 60_000;

/**
 * What a taker cannot mend by itself. `ofNoArea`: folders that no card names, so their conversations stay there. `claimed`: the
 * same, for two cards name them. `notHere`: the same, for their card does not have this computer bring them, and nobody is asked. `unsure`: a card that cannot be read here, or that names a repository, may claim them. `gone`: the same, for so `many` folders are no longer there, and `folders` are the three with the most conversations. `noFolder`: so
 * many conversations name no folder at all. `missing`: the kinds of source whose folder is not where it should be. `tooLong`:
 * things that no message holds. `unread`: files, folders and copies of its own that cannot be read, and lines that were lost
 * with one. `lostFrom`: there is no room for a copy, and from this day on something will be deleted that nobody else has.
 * `t3`: it cannot be read since that moment, or never could. `moved`: threads of T3 that went from one project to another, and
 * between these moments something was said in them of which nobody can tell where. `cuts`: of the newest long result T3 names
 * no file with the rest. `deletes`: it is set to delete old commands and their results.
 * `notLet`: so many conversations of the person's own areas stay because the store does not let this computer bring them. `late`: something of so many conversations was offered to the store an hour ago, since that moment, and it has not taken it. `olderWaits`: an older archive stands here, and nothing more is taken from it, because only `free` bytes are free where it `needs` so many, or the person wrote something else than a number. `twoTakeRest`: more than one card there takes the rest, so none counts. These four stand in the note alone.
 * `stays`: of these conversations the store hears nothing but their number and why they stay there, because they belong to an area
 * that it does not let this computer bring into, or may belong to one. In a beat they stand under no other name.
 * `desk`: Front Desk does not give its answers to this computer, or so many words to its coordinator wait here without an area. It stands in the note alone.
 */
export type Trouble = { ofNoArea: Untaken[]; claimed?: Untaken[]; notHere?: Untaken[]; unsure: Untaken[]; gone?: { folders: string[]; many: number }; noFolder: number; missing: string[]; tooLong: number; unread: number; lostFrom?: string; t3?: { why: typeof OF_T3[number]; since?: string }; moved?: Moved[]; cuts?: true; deletes?: true; notLet?: number; twoTakeRest?: true; late?: { conversations: number; since: string }; olderWaits?: { free: number; needs?: number }; stays?: Staying[]; desk?: { refused?: true; waits?: number } };
export type Untaken = { folder: string; conversations: number };
export type Moved = { conversation: string; from: string; to: string; since: string; until: string };
/** `changed`: it has another form than this release reads. `busy`: somebody held it for an hour. `missing`: it was read, and is not there any more. */
const OF_T3 = ['changed', 'busy', 'unreadable', 'missing'] as const;

/**
 * What became of a thing. `here` is on the disk, and `area` is the one
 * in which its conversation goes on. An older word of it may stand in another. `unreadable` need not be brought again. Everything else stays
 * with the computer that brings it. `later`: there is no room now. `not-yet`: this store does not know its kind, and a newer one may.
 * `unsure`: this store has it not from the computer that asks, which does not know in which area it was said, and nothing of it was kept.
 * `no-file`: a file that it names is not in `area` yet, and it is here only together with that. `mark`: that of the folder where it is, when it came from an older archive.
 */
const OF_A_THING = ['here', 'unreadable', 'later', 'not-yet', 'aside', 'failed', 'not-allowed', 'unsure', 'no-file'] as const;
export type Answered = { said: typeof OF_A_THING[number]; area?: string; mark?: string };

/** `beat-first`: this line has not said yet what time it is there, or a newer one has. `too-long`: nothing of it was taken, and nothing will be. */
const OF_A_MESSAGE = ['beat-first', 'later', 'too-long', 'no-message', 'too-old', 'store-too-old', 'no-key', 'failed', 'not-allowed'] as const;
/** What an agent asks. `conversations`: the names of the one that asks, that of T3 and that of the agent's program. `zone` and `day` are the asker's. */
export type Question = { area: string; conversations: { source: string; place: string }[]; zone: string; day: string; question: unknown };
/** An answer as data, with the lines to print. */
export type Answer = { lines: string[] } & Record<string, unknown>;
/** How far a computer is with what it brings into an area: since when nothing that it had seen by then waits there, and how many things the store cannot take. `inDoubt`: something waits there of which nobody knows whose it is, so it may belong here. `older`: what these older archives have for it is still coming over. */
export type Brought = { area: string; upTo?: string; waits: number; inDoubt?: true; older?: string[] };

/** A collection that a computer brings, by the id in the place of its files. */
export type Named = { area: string; id: string; name: string };
/** By the id that an older archive gave to a thing, the area that the person said, or null for one that stays behind. */
export type Areas = Record<string, string | null>;
/** `from` and `to` are whole days in UTC, and `to` is not among them. */
export type ListsAsked = { folder: string; from?: string; to?: string; withApart?: true };
/** When texts are counted for the search by meaning: at any hour, never, for that search is switched off, or between these times of a day, such as `19:00`. */
export type Means = 'on' | 'off' | { from: string; to: string };
/** An Ollama that counts new texts for the search by meaning, and what the model is called there. */
export type There = { address: string; model: string };
const ORDERS = ['open', 'choose', 'passphrase'] as const;
/**
 * A word of the person, with what proves it. `open` shows the state, `choose` sets the first passphrase and `passphrase` a new one. `allow` says yes to these rights, as they were shown. `accept` shows what the last copy lacks, and with `at` it says yes to the copy of that moment. `restore` does the same for going back to a copy, which is called as the state calls it. `zone` is that of the asker.
 * `whose` says of things that wait in the older archive on the asker's computer in which `areas` they belong, or null for what stays behind there.
 * `older lists` writes the lists of what came from an older archive into this folder, on the computer of the store alone. `withApart`: with what is kept apart, and that needs the proof. Whoever hears `lists under way` says the same again.
 * `meaning` shows what this does to the search by meaning, and with `yes` does it. `file`: the model lies there, on the computer of the store.
 * `counting` does the same with where new texts are counted: by the store's own computer, or by the Ollama `there`.
 * `add` lets the computer of this name in, which shows this key. `anew`: another key of that computer counts no more, or this key gets another name, and that needs the proof.
 */
export type Order = { zone: string } & ({ order: typeof ORDERS[number]; proof?: string } | { order: 'allow'; proof?: string; rights: Right[] } | { order: 'accept'; proof?: string; at?: string } | { order: 'restore'; proof?: string; copy: string; at?: string } | { order: 'whose'; proof?: string; areas: Areas } | { order: 'meaning'; proof?: string; means: Means; file?: string; yes?: true } | { order: 'counting'; proof?: string; there: There | 'here'; yes?: true } | ({ order: 'older lists'; proof?: string } & ListsAsked) | { order: 'add'; name: string; key: string; anew?: true; proof?: string });

/** What the store lets the computer do that a beat came from: into which areas it brings, and things of which kinds, and which areas it reads. Of any other that computer sends nothing, not even the name. */
export type Opens = { brings: { area: string; kinds: string[] }[]; reads: string[] };
/**
 * So far the store has `begun` to copy so many nights. `upTo`: a whole night of this number stands and was read back, so all that
 * was in the store before it was begun lies there. `gap`: another name than before says that something may have been lost.
 */
export type Safe = { begun: number; gap: string; upTo?: number };
/** What the store says to a message. `opens` answers a beat that says how far its areas are, and a store of an earlier release leaves it out. With `heard` comes the name of the archive's life, once it has one: another one than before says that it went back to a copy, and may hold less than it said. `lacks`: of the marks that the beat named, those whose folder is gone with all that was in it. `whose`: what the person said of things in the older archive there. `taken` has one answer for each thing, `parts` how many bytes of a file are there from its beginning, `clock-off` the milliseconds by which that computer's clock is ahead, `key-taken-back` the moment of it. */
export type Said = { said: 'taken'; things: Answered[] } | { said: 'parts'; upTo: number } | { said: 'answered'; answer: Answer } | { said: 'clock-off'; ahead: number; opens?: Opens } | { said: 'key-taken-back'; at: string } | { said: 'heard'; life?: string; safe?: Safe; lacks?: string[]; whose?: Areas; opens?: Opens } | { said: Exclude<typeof OF_A_MESSAGE[number], 'heard'> };

/** The version stands in the path and not in the text, so that a store hears it of a message that it could not read. */
export const pathOf = (name: 'beat' | 'bring' | 'file' | 'ask' | 'order') => `/${VERSION}/${name}`;
export const beatOf = (now: string, trouble?: Trouble, areas?: Brought[], life?: string, marks?: string[], collections?: Named[]) => written({ now, trouble, areas, life, marks, collections });
export const orderOf = (order: Order) => written(order);
export const askOf = (question: Question) => written(question);
export const deliveryOf = (things: Thing[]) => written({ things });
export const partOf = (part: FilePart) => written(part);

const isOf = <T extends string>(words: readonly T[], one: unknown): one is T => words.some((word) => word === one);
const isField = (one: unknown): one is string => typeof one === 'string' && one.length <= LONGEST_FIELD && one.isWellFormed();
const isNames = (one: unknown, most = MOST_NAMES): one is string[] => Array.isArray(one) && one.length <= most && one.every(isField);

/** More than any delivery of ours has. */
export const MOST_VALUES = 20_000;
/** Whether a text would become more values than a message may have. Counted without making one, for three million empty things would take a gigabyte. */
function isCrowded(text: string) {
  let values = 0;
  let quoted = false;
  for (let at = 0; at < text.length && values <= MOST_VALUES; at++) {
    const sign = text.charCodeAt(at);
    if (sign === 0x22) quoted = !quoted;
    else if (quoted) at += Number(sign === 0x5c);
    else values += Number(sign === 0x2c || sign === 0x5b || sign === 0x7b);
  }
  return values > MOST_VALUES;
}
/** The fields of a message, each one unknown still. What is no message has none. U+2028 and U+2029 never stand in one as they are, see `written`, and millions of them would double on the way to the writer. */
export const messageFrom = (text: string) => isCrowded(text) || /[\u2028\u2029]/.test(text) ? {} : fieldsOf(fromJson(text));

/** Which message a path names, or why it is not looked at. Of another version nothing but the version is known. */
export function namedBy(path: string): { name: string } | { said: 'no-message' | 'too-old' | 'store-too-old' } {
  const [, version, name] = /^\/(\d+)\/(.*)$/.exec(path) ?? [];
  if (version === undefined || name === undefined) return { said: 'no-message' };
  return Number(version) < OLDEST ? { said: 'too-old' } : Number(version) > VERSION ? { said: 'store-too-old' } : { name };
}

const momentOf = (one: unknown) => typeof one === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?Z$/.test(one) ? Date.parse(one) : NaN;
/** The moment that a beat names, or null when it is no beat. */
export function beatFrom({ now }: Record<string, unknown>) {
  const moment = momentOf(now);
  return Number.isNaN(moment) ? null : moment;
}

const isCount = (one: unknown): one is number => typeof one === 'number' && Number.isSafeInteger(one) && one >= 0;
/** What stands in a beat besides the time. Whatever is no trouble in our form is left out. */
export function troubleFrom({ trouble }: Record<string, unknown>): Trouble | undefined {
  const { ofNoArea, claimed, unsure, gone, noFolder, missing, tooLong, unread, lostFrom, t3, moved, cuts, deletes, notLet, twoTakeRest, late, olderWaits, stays, desk } = fieldsOf(trouble);
  const { refused, waits } = fieldsOf(desk);
  const { free, needs } = fieldsOf(olderWaits);
  const { conversations: ofLate, since: lateSince } = fieldsOf(late);
  const { why, since } = fieldsOf(t3);
  const { folders, many } = fieldsOf(gone);
  if (!Array.isArray(ofNoArea) || !Array.isArray(unsure) || !isCount(noFolder) || !isNames(missing) || !isCount(tooLong) || !isCount(unread)) return undefined;
  const untaken = (all: unknown[]) => all.flatMap((one): Untaken[] => {
    const { folder, conversations } = fieldsOf(one);
    return isField(folder) && isCount(conversations) ? [{ folder, conversations }] : [];
  });
  const threads = Array.isArray(moved) ? moved.map(fieldsOf).flatMap(({ conversation, from, to, since, until }): Moved[] => isField(conversation) && isField(from) && isField(to) && isField(since) && isField(until) ? [{ conversation, from, to, since, until }] : []) : [];
  const told = (Array.isArray(stays) ? stays : []).map(fieldsOf).flatMap(({ why, conversations }): Staying[] => isOf(REASONS, why) && isCount(conversations) && conversations ? [{ why, conversations }] : []);
  return {
    ofNoArea: untaken(ofNoArea), ...Array.isArray(claimed) && claimed.length ? { claimed: untaken(claimed) } : {}, unsure: untaken(unsure), ...isNames(folders) && isCount(many) ? { gone: { folders, many } } : {}, noFolder, missing, tooLong, unread,
    ...isField(lostFrom) ? { lostFrom } : {},
    ...isOf(OF_T3, why) ? { t3: { why, ...isField(since) ? { since } : {} } } : {},
    ...threads.length ? { moved: threads } : {},
    ...cuts === true ? { cuts } : {},
    ...deletes === true ? { deletes } : {},
    ...isCount(notLet) && notLet ? { notLet } : {},
    ...twoTakeRest === true ? { twoTakeRest } : {},
    ...isCount(ofLate) && isField(lateSince) ? { late: { conversations: ofLate, since: lateSince } } : {},
    ...typeof free === 'number' ? { olderWaits: { free, ...typeof needs === 'number' ? { needs } : {} } } : {},
    ...told.length ? { stays: told } : {},
    ...refused === true || isCount(waits) && waits ? { desk: { ...refused === true ? { refused } : {}, ...isCount(waits) && waits ? { waits } : {} } } : {},
  };
}

/** The store names a file after it, so it is never anything else. */
const isSum = (one: unknown): one is string => typeof one === 'string' && /^[0-9a-f]{64}$/.test(one);
const isSize = (one: unknown): one is number => isCount(one) && one <= LONGEST_FILE;
function fileFrom(one: unknown): FileOf | undefined {
  const { of, sum, size, not } = fieldsOf(one);
  if (!isField(of)) return undefined;
  return isSum(sum) && isSize(size) ? { of, sum, size } : isOf(MISSING, not) ? { of, not } : undefined;
}
/** A part of a file, or null when it is none. */
export function partFrom({ area, source, sum, size, from, bytes, apart }: Record<string, unknown>): FilePart | null {
  const isPart = isField(area) && isField(source) && isSum(sum) && isSize(size) && isSize(from) && typeof bytes === 'string' && /^[\w+/]*={0,2}$/.test(bytes);
  return isPart ? { area, source, sum, size, from, bytes, ...apart === true ? { apart } : {} } : null;
}

/** The areas of a beat. A taker of an earlier release names none. How far one is counts only for the life of the archive in which it was brought. */
export const areasFrom = ({ areas, life: its }: Record<string, unknown>, life: string | undefined): Brought[] => (Array.isArray(areas) ? areas.map(fieldsOf) : []).flatMap(({ area, upTo, waits, inDoubt, older }) =>
  isField(area) && isCount(waits) ? [{ area, waits, ...Number.isNaN(momentOf(upTo)) || its !== life ? {} : { upTo: String(upTo) }, ...inDoubt === true ? { inDoubt } : {}, ...isNames(older) && older.length ? { older } : {} }] : []);

/** The collections of a beat. */
export const collectionsFrom = ({ collections }: Record<string, unknown>): Named[] => (Array.isArray(collections) ? collections.map(fieldsOf) : []).flatMap(({ area, id, name }) => isField(area) && isField(id) && isField(name) ? [{ area, id, name }] : []);

/** The marks of a beat. Whoever names one had it from the store. */
export const marksFrom = ({ marks }: Record<string, unknown>): string[] => isNames(marks) ? marks : [];

/** More names than one conversation has. */
const MOST_CONVERSATIONS = 10;
/** The question itself is looked at by whoever answers. */
export function questionFrom({ area, conversations, zone, day, question }: Record<string, unknown>): Question | null {
  if (!isField(area) || !isField(zone) || !isField(day) || !Array.isArray(conversations) || conversations.length > MOST_CONVERSATIONS) return null;
  const names = conversations.map(fieldsOf).flatMap(({ source, place }) => isField(source) && isField(place) ? [{ source, place }] : []);
  return names.length === conversations.length ? { area, conversations: names, zone, day, question } : null;
}

const isRight = (one: unknown): one is Right => {
  const { area, computer, may, kind } = fieldsOf(one);
  return isField(area) && isField(computer) && (may === 'read' || may === 'bring') && (kind === undefined || isField(kind));
};
/** Nothing when one of them is none. */
export function areasOf(one: unknown): Areas | undefined {
  const all = Object.entries(fieldsOf(one));
  return typeof one === 'object' && one !== null && !Array.isArray(one) && all.every(([id, area]) => id && isField(id) && (area === null || isField(area))) ? Object.fromEntries(all) as Areas : undefined;
}
/** A day that there is. */
export const isDay = (one: unknown): one is string => typeof one === 'string' && /^\d{4}-\d\d-\d\d$/.test(one) && new Date(`${one}T00:00:00Z`).toJSON()?.startsWith(one) === true;
const isTime = (one: unknown): one is string => typeof one === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(one);
/** Nothing when it is none. From a time to the same one would be never or always. */
export function meansFrom(one: unknown): Means | undefined {
  if (one === 'on' || one === 'off') return one;
  const { from, to } = fieldsOf(one);
  return isTime(from) && isTime(to) && from !== to ? { from, to } : undefined;
}
/** Nothing when it is none. */
export function thereFrom(one: unknown): There | undefined {
  const { address, model } = fieldsOf(one);
  return isField(address) && isField(model) ? { address, model } : undefined;
}
export function orderFrom({ order, proof, zone, name, key, anew, rights, areas, at, copy, folder, from, to, withApart, means, file, there, yes }: Record<string, unknown>): Order | null {
  if (!isField(zone) || proof !== undefined && !isField(proof)) return null;
  const said = { zone, ...proof === undefined ? {} : { proof } };
  if (order === 'add') return isField(name) && name.trim() && isField(key) ? { order, name: name.trim(), key, ...anew === true ? { anew } : {}, ...said } : null;
  if (order === 'allow') return Array.isArray(rights) && rights.every(isRight) ? { order, rights: rights.map(({ area, computer, may, kind }) => ({ area, computer, may, ...kind === undefined ? {} : { kind } })), ...said } : null;
  if (order === 'whose') {
    const all = areasOf(areas);
    return all && Object.keys(all).length ? { order, areas: all, ...said } : null;
  }
  if (order === 'meaning') {
    const its = meansFrom(means);
    return its && (file === undefined || isField(file) && file && its === 'on') ? { order, means: its, ...file === undefined ? {} : { file }, ...yes === true ? { yes } : {}, ...said } : null;
  }
  if (order === 'counting') {
    const its = there === 'here' ? there : thereFrom(there);
    return its ? { order, there: its, ...yes === true ? { yes } : {}, ...said } : null;
  }
  if (order === 'older lists') return isField(folder) && folder && [from, to].every((day) => day === undefined || isDay(day)) ? { order, folder, ...isDay(from) ? { from } : {}, ...isDay(to) ? { to } : {}, ...withApart === true ? { withApart } : {}, ...said } : null;
  if (order === 'accept') return at === undefined || isField(at) ? { order, ...at === undefined ? {} : { at }, ...said } : null;
  if (order === 'restore') return isField(copy) && (at === undefined || isField(at)) ? { order, copy, ...at === undefined ? {} : { at }, ...said } : null;
  return isOf(ORDERS, order) ? { order, ...said } : null;
}

/** Looked at field by field, and what nobody knows is left out. A kind of a later release may have other fields, so it is asked first. */
function thingFrom(one: unknown): Thing | 'not-yet' | 'unreadable' {
  const { area, source, place, id, version, said, names, moved, unsure, project, files, text } = fieldsOf(one);
  if (isField(source) && !KINDS.has(source)) return 'not-yet';
  if (!isField(area) || !isField(source) || !isField(place) || !isField(id) || !isField(version) || typeof text !== 'string') return 'unreadable';
  if (said !== undefined && !isField(said) || names !== undefined && !isNames(names, MOST_KEYS) || project !== undefined && !isField(project)) return 'unreadable';
  const all = files === undefined ? [] : Array.isArray(files) && files.length <= MOST_NAMES ? files.map(fileFrom) : [undefined];
  if (all.includes(undefined)) return 'unreadable';
  return { area, source, place, id, version, ...said === undefined ? {} : { said }, ...names === undefined ? {} : { names }, ...moved === true ? { moved } : {}, ...unsure === true ? { unsure } : {}, ...project === undefined ? {} : { project }, ...all.length ? { files: all as FileOf[] } : {}, text };
}
/** The things of a delivery, or null when it is none. One that is no thing holds nobody up: it stands as what is said to it. */
export const thingsFrom = ({ things }: Record<string, unknown>) => Array.isArray(things) && things.length <= MOST_THINGS ? things.map(thingFrom) : null;

function opensFrom(one: unknown): { opens?: Opens } {
  const { brings, reads } = fieldsOf(one);
  if (!Array.isArray(brings) || !Array.isArray(reads)) return {};
  return { opens: { brings: brings.map(fieldsOf).flatMap(({ area, kinds }) => isField(area) && isNames(kinds) ? [{ area, kinds }] : []), reads: reads.filter(isField) } };
}

function safeFrom(one: unknown): { safe?: Safe } {
  const { begun, gap, upTo } = fieldsOf(one);
  return isSize(begun) && isField(gap) ? { safe: { begun, gap, ...isSize(upTo) ? { upTo } : {} } } : {};
}

/** What the store said to a message with so many things, or null when that is no answer to it. */
export function answerFrom(text: string, count: number): Said | null {
  const { said, things, ahead, at, upTo, answer, life, safe, lacks, whose, opens } = fieldsOf(fromJson(text));
  if (said === 'answered') {
    const { lines, ...more } = fieldsOf(answer);
    return Array.isArray(lines) && lines.every((one) => typeof one === 'string') ? { said, answer: { ...more, lines } } : null;
  }
  if (said === 'clock-off') return typeof ahead === 'number' ? { said, ahead, ...opensFrom(opens) } : null;
  if (said === 'parts') return isSize(upTo) ? { said, upTo } : null;
  if (said === 'key-taken-back') return typeof at === 'string' && !Number.isNaN(momentOf(at)) ? { said, at } : null;
  if (said === 'heard') return { said, ...isField(life) ? { life } : {}, ...safeFrom(safe), ...isNames(lacks) ? { lacks } : {}, ...areasOf(whose) ? { whose: areasOf(whose)! } : {}, ...opensFrom(opens) };
  if (said !== 'taken') return isOf(OF_A_MESSAGE, said) ? { said } : null;
  if (!Array.isArray(things) || things.length !== count) return null;
  const all = things.flatMap((thing): Answered[] => {
    const { said: word, area, mark } = fieldsOf(thing);
    return isOf(OF_A_THING, word) ? [{ said: word, ...typeof area === 'string' ? { area } : {}, ...isField(mark) ? { mark } : {} }] : [];
  });
  return all.length === count ? { said, things: all } : null;
}
