import { createHash } from 'node:crypto';
import type { MayRead } from '../../../both/areas/offers.ts';
import { kindOfFile, olderFileIn, textFrom, type OlderFile } from '../../../both/conversations/offers.ts';
import type { Numbered, Reading } from '../../records/offers.ts';

/** So many bytes go out at once. */
const PART = 1024 * 1024;
/** What of a file somebody gets. `size` and `sum` are those of all of it. */
export type Handed = { name: string; size: number; sum: string; bytes: Uint8Array };

/** The bytes of a file, from there on. Nothing for one that is not there. */
async function bytesFrom(reading: Reading, leave: MayRead, records: string, { name, words, sum, size = 0 }: OlderFile, from: number, most: number): Promise<Handed | undefined> {
  if (words !== undefined) {
    const all = Buffer.from(words);
    return { name, size: all.length, sum: createHash('sha256').update(all).digest('hex'), bytes: all.subarray(from, from + most) };
  }
  const bytes = sum === undefined ? undefined : await reading.bytes(leave, records, sum, from, most);
  return sum === undefined || !bytes ? undefined : { name, size, sum, bytes };
}

/** A part of what this piece holds: of a file its bytes, and else the text as its source gave it. */
export const partOfFile = (reading: Reading, leave: MayRead, records: string, piece: Numbered, given: string, from: number) => bytesFrom(reading, leave, records, olderFileIn(piece) ?? { name: piece.id, words: given }, from, PART);

/** The text of a file from this byte on, more than a page holds, or that it is `none`. Nothing when its bytes are not there. `text` may end before `size`. */
export async function textOfFile(reading: Reading, leave: MayRead, records: string, file: OlderFile, from: number, letters: number) {
  // No sign takes more than four bytes.
  const found = await bytesFrom(reading, leave, records, file, from, 4 * letters);
  if (!found) return undefined;
  const { size, bytes } = found;
  const kind = kindOfFile(file.name);
  const text = kind === 'file' ? textFrom(bytes, from + bytes.length >= size) : undefined;
  return text === undefined ? { none: true as const, size, kind } : { text, size };
}
