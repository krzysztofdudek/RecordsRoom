import { createHash } from 'node:crypto';
import type { Who } from '../../../both/conversations/offers.ts';
import { isFile } from '../../records/offers.ts';
import { NUMBERS } from './entry.ts';

/** The one file that turns texts into numbers. Rows of two files are never compared. */
export const MODEL = { name: 'bge-m3 as F16', sum: 'daec91ffb5dd0c27411bd71f29932917c49cf529a641d0168496c3a501e3062c', size: 1_157_671_200 };
/** So many numbers it gives for a text. */
export const LENGTH = 1024;

/** So much of a message counts, in signs, and of a question. */
const MOST = 6000;
const OF_A_QUESTION = 2000;
/** A file is cut into parts, and each of them begins with the end of the one before. */
const PART = 1500;
const AGAIN = 200;
/** An agent's shorter messages say what it does next. */
const SHORT = 80;
/** What an agent's program puts in by itself. */
const PUT_IN = /^\s*(<[a-z][\w-]*[ >]|\[Request interrupted)/;

export type Worded = { source: string; who: Who; title: string; text: string };
/** Where in its text a part of a file begins. */
export const partAt = (part: number) => part * (PART - AGAIN);
/** The texts that are counted of what one writer said in a thing. None of what words alone find. */
export function countedOf({ source, who, title, text }: Worded): string[] {
  if (!text.trim() || who === 'a program' || who === 'an agent' && text.length <= SHORT || who === 'nobody knows who' && PUT_IN.test(text)) return [];
  if (!isFile(source)) return [text.slice(0, MOST).toWellFormed()];
  const parts = Math.max(1, Math.ceil((text.length - AGAIN) / (PART - AGAIN)));
  return Array.from({ length: parts }, (_, part) => `${title}\n${text.slice(partAt(part), partAt(part) + PART)}`.toWellFormed());
}
/** What is counted of a question, or nothing where it has no word. */
export const askedWith = (question: string) => question.trim().slice(0, OF_A_QUESTION).toWellFormed();
export const sumOf = (text: string) => createHash('sha256').update(text).digest('hex');

const DAY = 24 * 60 * 60_000;
/** The week of a place in the word index, by its Monday in UTC. Day 0 was a Thursday. */
export const WEEK = `(rowid / ${NUMBERS} + 3) / 7`;
const dayOf = (place: number) => Math.floor(place / NUMBERS);
export const mondayOf = (week: number) => new Date((week * 7 - 3) * DAY).toISOString().slice(0, 10);
export const weekOf = (place: number) => mondayOf(Math.floor((dayOf(place) + 3) / 7));
/** When the day of a place begins. */
export const dawnOf = (place: number) => new Date(dayOf(place) * DAY).toISOString();
export const weekFrom = (monday: string) => ({ from: Date.parse(monday), to: Date.parse(monday) + 7 * DAY });
/** Two lists of places are alike when they have as many and the same sum. It is taken of the rest, for the whole would not fit in a number. */
export const REST = 2 ** 31 - 1;
export type Mark = { places: number; sum: number };
export const isAlike = (one: Mark | undefined, other: Mark | undefined) => one?.places === other?.places && one?.sum === other?.sum;

/** One bit for each number: whether it is above nothing. */
export function bitsFrom(numbers: ArrayLike<number>): Uint8Array {
  const bits = new Uint8Array(LENGTH / 8);
  for (let n = 0; n < LENGTH; n++) if (numbers[n]! > 0) bits[n >> 3]! |= 1 << (n & 7);
  return bits;
}
/** How alike two rows are, up to 1. The model gives each of them the length 1. */
export const likeness = (one: Float32Array, other: Float32Array) => one.reduce((so, n, at) => so + n * other[at]!, 0);

/** In how many bits each of these rows differs from the question. `all` holds the bits of one row behind those of another. */
export function distances(question: Uint8Array, all: Uint8Array): Uint16Array {
  const words = LENGTH / 32;
  const [asked, rows] = [question, all].map((one) => new Uint32Array(one.buffer.slice(one.byteOffset, one.byteOffset + one.length))) as [Uint32Array, Uint32Array];
  const out = new Uint16Array(rows.length / words);
  for (let row = 0, at = 0; row < out.length; row++) {
    let so = 0;
    for (let n = 0; n < words; n++, at++) {
      let x = rows[at]! ^ asked[n]!;
      x -= x >>> 1 & 0x55555555;
      x = (x & 0x33333333) + (x >>> 2 & 0x33333333);
      so += Math.imul(x + (x >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24;
    }
    out[row] = so;
  }
  return out;
}
/** So far away that as many as these are nearer or as near. */
export function reachOf(all: Uint16Array[], most: number) {
  const each = new Uint32Array(LENGTH + 1);
  for (const some of all) for (const one of some) each[one]! += 1;
  let so = 0;
  return each.findIndex((n) => (so += n) >= most);
}

/** A row as it is kept, four bytes for each number: with one byte 4 of 220 questions had another first result. */
export const bytesOf = (numbers: Float32Array) => new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength);
/** Nothing when these bytes are no row. */
export function numbersOf(bytes: Uint8Array): Float32Array | undefined {
  if (bytes.length !== LENGTH * 4) return undefined;
  const numbers = new Float32Array(new Uint8Array(bytes).buffer);
  return numbers.every(Number.isFinite) ? numbers : undefined;
}
/** On their way between two programs. */
export const packed = (numbers: Float32Array) => Buffer.from(bytesOf(numbers)).toString('base64');
export const unpacked = (text: unknown) => typeof text === 'string' ? numbersOf(Buffer.from(text, 'base64')) : undefined;
