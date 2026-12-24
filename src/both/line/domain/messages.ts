import { KINDS } from '../../areas/offers.ts';
import { fieldsOf, fromJson } from '../../json.ts';
import { written, type Thing } from './lines.ts';

/** The version of the messages that this release speaks, and the oldest one that it takes. */
const VERSION = 1;
const OLDEST = 1;
/** No message is longer, in bytes as it is written. */
export const LONGEST_MESSAGE = 10 * 1024 * 1024;
/** A delivery up to this length always finds room at the store, whatever others send. */
export const FINDS_ROOM = 1024 * 1024;
export const MOST_THINGS = 100;
const MOST_NAMES = 100;
/** All but the text of a thing, in signs. */
const LONGEST_FIELD = 4096;
/** How long a message may be on its way, and how long a line may be quiet. */
export const TO_A_MESSAGE = 5 * 60_000;
/** How long a computer waits for an answer once its message has left: longer than the minute for which the writer may stand still before it is started again. */
export const PATIENCE = 2 * 60_000;

/**
 * What a taker cannot mend by itself. `ofNoArea`: folders whose conversations no card has this computer bring, so they stay
 * there. `unsure`: the same, but a card that cannot be read here, or that names a repository, may claim them. `noFolder`: so
 * many conversations name no folder at all. `missing`: the kinds of source whose folder is not where it should be. `tooLong`:
 * things that no message holds. `unread`: files, folders and copies of its own that cannot be read, and lines that were lost
 * with one. `lostFrom`: there is no room for a copy, and from this day on something will be deleted that nobody else has.
 */
export type Trouble = { ofNoArea: Untaken[]; unsure: Untaken[]; noFolder: number; missing: string[]; tooLong: number; unread: number; lostFrom?: string };
export type Untaken = { folder: string; conversations: number };

/**
 * What became of a thing. `here` is on the disk, in this area. `unreadable` need not be brought again. Everything else stays
 * with the computer that brings it. `later`: there is no room now. `not-yet`: this store does not know its kind, and a newer one may.
 */
const OF_A_THING = ['here', 'unreadable', 'later', 'not-yet', 'aside', 'failed', 'not-allowed'] as const;
export type Answered = { said: typeof OF_A_THING[number]; area?: string };

/** `beat-first`: this line has not said yet what time it is there, or a newer one has. `too-long`: nothing of it was taken, and nothing will be. */
const OF_A_MESSAGE = ['heard', 'beat-first', 'later', 'too-long', 'no-message', 'too-old', 'store-too-old', 'no-key', 'failed'] as const;
/** What the store says to a message. `taken` has one answer for each thing, `clock-off` the milliseconds by which that computer's clock is ahead, `key-taken-back` the moment of it. */
export type Said = { said: 'taken'; things: Answered[] } | { said: 'clock-off'; ahead: number } | { said: 'key-taken-back'; at: string } | { said: typeof OF_A_MESSAGE[number] };

/** The version stands in the path and not in the text, so that a store hears it of a message that it could not read. */
export const pathOf = (name: 'beat' | 'bring') => `/${VERSION}/${name}`;
export const beatOf = (now: string, trouble?: Trouble) => written({ now, trouble });
export const deliveryOf = (things: Thing[]) => written({ things });

const isOf = <T extends string>(words: readonly T[], one: unknown): one is T => words.some((word) => word === one);
const isField = (one: unknown): one is string => typeof one === 'string' && one.length <= LONGEST_FIELD && one.isWellFormed();
const isNames = (one: unknown): one is string[] => Array.isArray(one) && one.length <= MOST_NAMES && one.every(isField);

/** More than any delivery of ours has. */
const MOST_VALUES = 20_000;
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
  const { ofNoArea, unsure, noFolder, missing, tooLong, unread, lostFrom } = fieldsOf(trouble);
  if (!Array.isArray(ofNoArea) || !Array.isArray(unsure) || !isCount(noFolder) || !isNames(missing) || !isCount(tooLong) || !isCount(unread)) return undefined;
  const untaken = (all: unknown[]) => all.flatMap((one): Untaken[] => {
    const { folder, conversations } = fieldsOf(one);
    return isField(folder) && isCount(conversations) ? [{ folder, conversations }] : [];
  });
  return { ofNoArea: untaken(ofNoArea), unsure: untaken(unsure), noFolder, missing, tooLong, unread, ...isField(lostFrom) ? { lostFrom } : {} };
}

/** Looked at field by field, and what nobody knows is left out. A kind of a later release may have other fields, so it is asked first. */
function thingFrom(one: unknown): Thing | 'not-yet' | 'unreadable' {
  const { area, source, place, id, version, said, names, text } = fieldsOf(one);
  if (isField(source) && !KINDS.has(source)) return 'not-yet';
  if (!isField(area) || !isField(source) || !isField(place) || !isField(id) || !isField(version) || typeof text !== 'string') return 'unreadable';
  if (said !== undefined && !isField(said) || names !== undefined && !isNames(names)) return 'unreadable';
  return { area, source, place, id, version, ...said === undefined ? {} : { said }, ...names === undefined ? {} : { names }, text };
}
/** The things of a delivery, or null when it is none. One that is no thing holds nobody up: it stands as what is said to it. */
export const thingsFrom = ({ things }: Record<string, unknown>) => Array.isArray(things) && things.length <= MOST_THINGS ? things.map(thingFrom) : null;

/** What the store said to a message with so many things, or null when that is no answer to it. */
export function answerFrom(text: string, count: number): Said | null {
  const { said, things, ahead, at } = fieldsOf(fromJson(text));
  if (said === 'clock-off') return typeof ahead === 'number' ? { said, ahead } : null;
  if (said === 'key-taken-back') return typeof at === 'string' && !Number.isNaN(momentOf(at)) ? { said, at } : null;
  if (said !== 'taken') return isOf(OF_A_MESSAGE, said) ? { said } : null;
  if (!Array.isArray(things) || things.length !== count) return null;
  const all = things.flatMap((thing): Answered[] => {
    const { said: word, area } = fieldsOf(thing);
    if (!isOf(OF_A_THING, word)) return [];
    return typeof area === 'string' ? [{ said: word, area }] : [{ said: word }];
  });
  return all.length === count ? { said, things: all } : null;
}
