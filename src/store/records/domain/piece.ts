import { createHash } from 'node:crypto';
import type { Holds } from '../../../both/conversations/offers.ts';

/** What a source gave at once. `computer` is the one the key named, `came` when the store took it, `sum` that of the text as it came. */
export type Piece = {
  source: string; place: string; id: string; version: string;
  computer: string; said?: string; came: string; names?: string[]; sum: string; holds?: Holds; text: string;
};
export type Numbered = Piece & { number: number };
/** `unread`: the numbers of pieces that are there and are no longer what was written. */
export type Read = { pieces: Numbered[]; unread: number[] };
type Named = Pick<Piece, 'source' | 'place' | 'id' | 'version' | 'names' | 'sum'>;
/** What the register and the places note of a piece. `file` is the week and its part, such as `2026-12-14.1`. */
export type Noted = Named & { computer: string; number: number; file: string };

const sum = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export const textSum = (text: string) => sum(text);

/** Of these only the newest text counts. Their version is the checksum of the text, so one that was changed back has the version it had before. */
const CHANGING: ReadonlySet<string> = new Set(['documents', 'workspace']);
export const isChanging = (source: string) => CHANGING.has(source);
/**
 * By which the same thing is found again. `thing`: its own sum, and of a file or a document also the one that all its texts
 * share. It stands here when all of them were last noted with one number. Another text under the same version is another
 * thing, for the version was to tell them apart, and what is not kept is lost. `names`: one for each further name of it.
 */
export function sumsOf({ source, place, id, version, names = [], sum: text }: Named) {
  const own = [source, place, id, version, text];
  return { thing: [sum(...own), ...isChanging(source) ? [sum(source, place, id)] : []], names: names.map((name) => sum(...own, name)) };
}
/** A conversation or a file, without its words. */
export const placeSum = ({ source, place }: Pick<Piece, 'source' | 'place'>) => sum(source, place);
