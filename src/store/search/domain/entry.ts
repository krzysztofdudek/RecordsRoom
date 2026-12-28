import { lineOf, type Holds } from '../../../both/conversations/offers.ts';
import { isChanging, momentOf, type Numbered } from '../../records/offers.ts';
import { BESIDE, plain, wordsOf } from './words.ts';

/**
 * What the index keeps of a piece. `title` without `text` is the name of the whole conversation from here on, `given` by a
 * person or by a program. `unread`: something in it could not be read, or all of it, so that is not searched, and it is told.
 */
export type Entry = {
  number: number; source: string; place: string; id: string; version: string; sum: string; names?: string[]; computer: string;
  came: string; at: number; holds?: Holds; title?: string; given?: boolean; text?: string; unread?: true;
};

/** A database cuts a text at a zero byte, and changes half a character. */
const kept = (text: string) => text.toWellFormed().replaceAll('\0', ' ');

/** What a command or a tool gave back is named in `holds` and gives no words, and neither does what only repeats a message. */
export function entryOf({ number, source, place, id, version, sum, names, computer, said, came, text }: Numbered): Entry {
  const entry = { number, source, place, id, version, sum, names, computer, came, at: momentOf(said, came) };
  if (isChanging(source)) return { ...entry, title: kept(id), text: kept(text) };
  const line = lineOf(source, text);
  if (!line) return { ...entry, unread: true };
  const { holds, words, title, unread } = line;
  return {
    ...entry, holds,
    ...title ? { title: kept(title.text), given: title.given } : {},
    ...words.length ? { text: kept(words.join('\n\n')) } : {},
    ...unread ? { unread } : {},
  };
}

const DAY = 24 * 60 * 60_000;
/** More pieces than an archive will ever number. With a day before it, the number still is one that JavaScript holds exactly. */
const NUMBERS = 2 ** 37;
/** Its place in the word index: by the day, so that the latest are found first and a time is a stretch of places, whatever came in first. */
export const placeOf = (at: number, number: number) => Math.floor(at / DAY) * NUMBERS + number;
export const numberAt = (place: number) => place % NUMBERS;
const LAST = DAY * 2 ** 15;
/** The places of all that was said from one moment up to and without another, and whether more stands there: the rest of the day of either. */
export function placesWithin(from = 0, to = LAST) {
  const [first, last] = [from, to].map((one) => Math.min(Math.max(one, 0), LAST)) as [number, number];
  return { first: placeOf(first, 0), last: placeOf(last + DAY - 1, 0) - 1, more: first % DAY !== 0 || last % DAY !== 0 };
}

export type Kind = 'source' | 'computer';
/** A word that nobody can type. */
export const aboutWord = (kind: Kind, value: string) => `${BESIDE}${kind}z${[...plain(value)].map((one) => one.codePointAt(0)!.toString(36).padStart(4, '0')).join('')}`;
/** What an entry is listed under: its words, and beside them what a filter asks for and its sign. */
export const listed = ({ title = '', text = '', source, computer, sign }: Pick<Entry, 'title' | 'text' | 'source' | 'computer'> & { sign: string }) =>
  [[title, text].flatMap(wordsOf).join(' '), [aboutWord('source', source), aboutWord('computer', computer), sign].join(' ')] as const;

/** 16 letters by chance. The word index leaves out the letters that a word shares with the one before it, so only the last ten stand there for certain. */
export const signFrom = (bytes: Uint8Array) => `${BESIDE}${Array.from(bytes, (one) => String.fromCharCode(97 + one % 26)).join('')}`;
export const SIGN_LETTERS = 16;
export const tailOf = (sign: string) => sign.slice(-10);

/** One of the things that have the same source, place and id. */
export type Twin = { number: number; version: string; sum: string };
/** So that 10 comes after 9. */
const rank = (version: string) => version.replace(/\d+/g, (digits) => digits.padStart(20, '0'));
const lowest = (all: Twin[]) => Math.min(...all.map(({ number }) => number));

/**
 * Which of them are shown, whatever came in first. Of a file and a document the newest text. Of anything else the highest
 * version, and when two texts came under it, both, for nobody knows which one is right.
 */
export function shownOf(source: string, twins: Twin[]) {
  if (isChanging(source)) return twins.length ? [Math.max(...twins.map(({ number }) => number))] : [];
  const versions = twins.map(({ version }) => rank(version)).toSorted();
  const top = twins.filter(({ version }) => rank(version) === versions.at(-1));
  return [...Map.groupBy(top, ({ sum }) => sum).values()].map(lowest);
}
/** The names of one that is shown: its own, and those of all that it stands for. */
export function namesOf(source: string, twins: (Twin & { names: string[] })[], number: number) {
  const mine = twins.find((one) => one.number === number);
  const beside = twins.filter((one) => one.sum !== mine?.sum && shownOf(source, twins).some((shown) => twins.find((other) => other.number === shown)?.sum === one.sum));
  return [...new Set(twins.filter((one) => !beside.includes(one)).toSorted((a, b) => a.number - b.number).flatMap(({ names }) => names))];
}
