import type { Cards, Staying } from '../../areas/offers.ts';
import { LOG_LINES, type LogLine } from '../../faults/offers.ts';
import { fieldsOf, fromJson } from '../../json.ts';
import type { Areas, Means, Named, Order, Safe, There } from './messages.ts';

/** A thing on its way into the archive, as far as the store's programs look at it. `moved`: its computer saw the conversation go to this area, and what it brings of it from then on was said here. `unsure`: its computer cannot tell in which area it was said, so only a store that has it already from the same computer takes it. `project`: how the one is called in which it was said. */
export type Thing = { area: string; source: string; place: string; id: string; version: string; said?: string; names?: string[]; moved?: true; unsure?: true; project?: string; files?: FileOf[]; text: string };
/**
 * A file that a thing names and does not hold. `of` says which: the field of the thing, or the id of what was attached. Its bytes
 * come apart, under their checksum, or `not` says why they never do. `gone`: nothing is there any more, or another file.
 * `like-a-key`: it may be a key or a password. `elsewhere`: it is none that such a thing may name. `no-room`: the taker had none for it.
 */
export type FileOf = { of: string; sum: string; size: number } | { of: string; not: typeof MISSING[number] };
export const MISSING = ['gone', 'like-a-key', 'too-long', 'elsewhere', 'no-room'] as const;
export const isBrought = (file: FileOf): file is Extract<FileOf, { sum: string }> => 'sum' in file;
/** Bytes of a file from there on, in base64. Without any it only asks how much of the file is there. `apart`: the file is kept away from agents, whatever stands in it. */
export type FilePart = { area: string; source: string; sum: string; size: number; from: number; bytes: string; apart?: true };
/** What the store asks of the writer. `smaller`: the next step of making pictures smaller. `look`: the cards may have changed. `take`: one answer for each thing, once all of them are on the disk. `tidy`: pack what takes nothing in any more. `index`: read on for the search. `copy`: the next step of the copy of the night, if one is due. `part`: put a part of a file to the others. `heard`: what a computer reported. `order`: a word of the person. `meaning`: the next step for the search by meaning, or the texts that are to be counted next, more of them when that is done `elsewhere`. `numbers`: what came of those of an area. `means`: the person said so, and it was proved. */
export type WriterLine = { do: 'look' } | { do: 'tidy' } | { do: 'index'; within?: number } | { do: 'copy' } | { do: 'take'; computer: string; things: Thing[] } | { do: 'part'; computer: string; part: FilePart } | { do: 'heard'; computer: string; said: Reported } | { do: 'order'; computer: string; order: Order; model?: ModelIs } | { do: 'meaning'; where?: 'elsewhere' } | { do: 'numbers'; area: string; rows: { sum: string; numbers?: string }[] } | { do: 'means'; means: Means } | { do: 'smaller' };

/** The model for the search by meaning, as the store has it: `isHere`, or `missing` since a first try to fetch it. `elsewhere`: the Ollama that counts new texts, which was `seen` last then, and has `another` model or `none` of that name, or is too `slow`. */
export type ModelIs = { isHere: boolean; missing?: string; elsewhere?: There & { seen?: string; is?: 'another' | 'none' | 'slow' } };

/** What the store asks of the program that writes the lists of an older archive. `areas`: the names of all. `from` and `to` are days, and `to` is not among them. It reads no piece with a higher number than `upTo`. `whose`: what the person said of things without an area, by their ids. */
export type ListsLine = { folder: string; areas: string[]; zone: string; from?: string; to?: string; withApart?: true; upTo: number; whose: Areas };

/** What the store keeps of a computer's beats. `at`: when it spoke last, and `refused` when nothing is taken from there. `areas`: of each area how far it is there, by the store's clock. `t3`: that cannot be read there. `stays`: so many conversations stay there, by the reason. */
export type Reported = { collections?: Named[]; at?: string; refused?: true; stays?: Staying[]; t3?: { since?: string; changed?: true }; areas: Record<string, { upTo?: string; waits: number; inDoubt?: true; older?: string[] }> };
/** What the writer tells the store: the cards, which computer has which key, by its public half, what each of them reported last, whether the person has chosen a passphrase, the name of the archive's life, what a computer may rely on of the nightly copy. `marks`: of each folder that holds things of an older archive. `whose`: what the person said of the older archive on each computer. `meaning`: what the person said of the search by meaning, the zone of its hours, and the Ollama elsewhere that counts. `isBroken`: it stands still until the person mends it. */
export type Told = Cards & { computers: { name: string; key: string; takenBack?: string }[]; heard: Record<string, Reported>; isSetUp: boolean; life?: string; safe?: Safe; marks?: string[]; whose?: Record<string, Areas>; meaning?: { means: Means; zone: string; there?: There }; isBroken?: true };

export const ENDED = 'ended';
/** No line is longer, in bytes. */
export const LONGEST = 64 * 1024 * 1024;

/** The one way a line is written. Some readers break a line at U+2028 and U+2029, which JSON leaves as they are. */
export const written = (value: unknown) => `${JSON.stringify(value).replace(/[\u2028\u2029]/g, (sign) => sign === '\u2028' ? '\\u2028' : '\\u2029')}\n`;

/** Takes bytes as they come and gives the lines that are whole, or null when one grows too long. */
export function linesOf() {
  let parts: Uint8Array[] = [];
  let size = 0;
  return (bytes: Uint8Array): string[] | null => {
    const lines: string[] = [];
    for (let from = 0; ;) {
      const end = bytes.indexOf(10, from);
      const part = bytes.subarray(from, end < 0 ? bytes.length : end);
      if (size + part.length > LONGEST) return null;
      size += part.length;
      parts.push(part);
      if (end < 0) return lines;
      lines.push(Buffer.concat(parts).toString('utf8'));
      parts = [];
      size = 0;
      from = end + 1;
    }
  };
}

/** What a line of a helper says, or null when it is none of the three it may be. An answer has the number of its question, and a line for the log is a name from its list. */
export function saidFrom(text: string): { told: Told } | { n: number; answer: unknown } | { log: LogLine } | null {
  const fields = fieldsOf(fromJson(text));
  if ('answer' in fields) return typeof fields.n === 'number' ? { n: fields.n, answer: fields.answer } : null;
  if ('log' in fields) {
    const log = LOG_LINES.find((one) => one === fields.log);
    return log ? { log } : null;
  }
  const { cards, unread, unknown, computers, heard, isSetUp } = fieldsOf(fields.told);
  return [cards, unread, unknown, computers].every(Array.isArray) && typeof heard === 'object' && heard && typeof isSetUp === 'boolean' ? { told: fields.told as Told } : null;
}
