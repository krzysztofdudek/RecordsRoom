import { createHash } from 'node:crypto';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import { isBrought } from '../../../both/line/offers.ts';
import { toldBy, type Numbered } from '../../records/offers.ts';
import { lineFrom } from './fields.ts';
import { restOf } from './rest.ts';
import { writersOf, type Writer } from './writer.ts';

/** `from` and `to` are days in UTC, and `to` is not among them. */
export type Days = { from?: string; to?: string };
/** The bytes of a file, read anew, and nothing for one that is not there. */
export type Bytes = { size: number; sum: string };

/** What a person has to know beside the lists: from when to when they were read, and how much does not stand in them. `apart`: how many things of each area are kept apart, only when the lists have them. */
export type Written = { from: string; to: string; last?: string; things: number; writers: number; otherwise: number; unread: number; apart?: Record<string, number> };
/** Before each thing to which the person gave an area, and each that they left in the older archive. */
export const [GIVEN, LEFT] = ['given', 'left behind'] as const;
/** Why one is kept apart that was not offered so. */
const BY_ITSELF = 'it was not offered as kept apart';

/** Of these the older archive counts the bytes as they stood there, and not the words that it read out of them. */
const AS_IT_STOOD: ReadonlySet<unknown> = new Set(['message', 'mail', 'meeting', 'answer']);
const secondOf = (time: unknown) => {
  const at = typeof time === 'string' ? toldBy(time) : NaN;
  return Number.isNaN(at) ? '' : `${new Date(at).toISOString().slice(0, 19)}Z`;
};
const sumOf = (bytes: Uint8Array): Bytes => ({ size: bytes.length, sum: `sha256:${createHash('sha256').update(bytes).digest('hex')}` });

type Beside = { of: string; sum: string; size: number };
/** What a thing says, and the files beside it. `counted` holds what the line of the thing itself counts, when the thing does not hold it. Each of `hang` gets a line of its own. `long` are fields of the thing that were too long to stand in it. */
export function heldBy({ text, files = [] }: Pick<Numbered, 'text' | 'files'>) {
  const thing = fieldsOf(fromJson(text));
  const isAsItStood = AS_IT_STOOD.has(thing.kind);
  const name = isAsItStood ? 'original' : 'words';
  // Behind those that the older archive offered stand the long fields that the taker laid beside the thing.
  const offered = Array.isArray(thing.files) ? thing.files.length : 0;
  const all = files.flatMap((one, n) => isBrought(one) ? [{ one, isField: n >= offered }] : []);
  const counted = thing.kind === 'conversation' || typeof thing[name] === 'string' ? undefined : all.find(({ one }) => one.of === name)?.one;
  return {
    thing, counted, hang: all.filter(({ one, isField }) => one !== counted && (!isField || isAsItStood && one.of === 'words')).map(({ one }) => one),
    long: all.filter(({ one, isField }) => isField && one.of !== 'words' && one.of !== 'original').map(({ one }) => one),
  };
}

/** A name is a word of the person's, so only its checksum stands in a list. */
const nameSum = (name: string) => createHash('sha256').update(name).digest('hex');
/** The file in which a line stands. When its program wrote that anew, all lines of it get the next version. */
export const fileOf = (id: string) => id.replace(/\/line\/\d+$/, '');
const inRow = (version: string) => version.padStart(20, '0');

/** One text of a thing as it lies here, in lines that sort beside the others of its thing: its own, and one for each file that hangs on it. `counted` are the bytes of the file that holds what its own line counts. */
export function foundIn({ source, version, names = [], text }: Numbered, area: string, isApart: boolean, { thing, counted, hang, long }: { thing: Record<string, unknown>; counted: Bytes | undefined; hang: (Pick<Beside, 'of'> & Bytes)[]; long: Record<string, string> }) {
  const { kind, id, said, seen, begins, ends, apart, sum: noted } = thing;
  const isAsItStood = AS_IT_STOOD.has(kind);
  const inIt = (name: string) => { const held = thing[name]; return typeof held === 'string' ? sumOf(Buffer.from(held)) : undefined; };
  const its = kind === 'conversation' ? undefined : inIt(isAsItStood ? 'original' : 'words') ?? counted;
  const time = kind === 'meeting' ? [begins, ends].map(secondOf).filter(Boolean).join(' ') : secondOf(said);
  const [day = ''] = [time, secondOf(seen)].filter(Boolean);
  const lineOf = (file: string, of: Bytes | undefined, rest: string, ...more: string[]) =>
    lineFrom(String(kind), String(id), inRow(version), area, time, isApart ? 'apart' : '', of && `${of.size}`, of?.sum, names.join(' '), rest, day.slice(0, 10), file, isApart && apart !== true ? BY_ITSELF : '', ...more);
  const words = isAsItStood ? inIt('words') : undefined;
  return {
    file: kind === 'line' ? { name: fileOf(String(id)), version: inRow(version) } : undefined,
    lines: [
      lineOf('', its, restOf({ ...thing, ...long }), typeof noted === 'string' && noted !== its?.sum ? noted : '', writersOf(source, text).map(({ theirs = '', ours, why = '', unchecked = '' }) => [theirs, ours, why, unchecked].join('|')).join('|')),
      ...words ? [lineOf(nameSum('words'), words, '')] : [], ...hang.map((one) => lineOf(nameSum(one.of), one, '')),
    ],
  };
}
/** Who wrote it, out of that line, four fields for each. No word for a writer, no reason and no name of a program holds the sign between them. */
export function noted(said: string): Writer[] {
  const all = said === '' ? [] : said.split('|');
  return Array.from({ length: all.length / 4 }, (_, n) => {
    const [theirs, ours = '', why, unchecked] = all.slice(4 * n, 4 * n + 4);
    return { ours, ...theirs ? { theirs } : {}, ...why ? { why } : {}, ...unchecked ? { unchecked } : {} };
  });
}
