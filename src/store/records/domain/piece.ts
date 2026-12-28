import { createHash } from 'node:crypto';
import type { Holds } from '../../../both/conversations/offers.ts';
import { isBrought, type FileOf } from '../../../both/line/offers.ts';

/** What a source gave at once. `key` opens it, and `within` the conversation in which it stands. `computer` is the one the key named, `came` when the store took it, `project` the one in which it was said, `sum` that of the text as it came, `files` those that it names and does not hold. */
export type Piece = {
  source: string; place: string; id: string; version: string;
  key?: string; within?: string; computer: string; said?: string; came: string; names?: string[]; files?: FileOf[]; project?: string; sum: string; holds?: Holds; text: string;
};
export type Numbered = Piece & { number: number };
/** `unread`: the numbers of pieces that are there and are no longer what was written. */
export type Read = { pieces: Numbered[]; unread: number[] };
type Named = Pick<Piece, 'source' | 'place' | 'id' | 'version' | 'names' | 'files' | 'sum'>;
/** What the register and the places note of a piece. `file` is the week and its part, such as `2026-12-14.1`. */
export type Noted = Named & { key?: string; within?: string; holds?: Holds; came: string; computer: string; number: number; file: string };

const sum = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export const textSum = (text: string) => sum(text);

/** Their version is the checksum of the text, so one that was changed back has the version it had before. */
const FILES: ReadonlySet<string> = new Set(['documents', 'workspace', 'collection']);
export const isFile = (source: string) => FILES.has(source);
/** Of these only the newest text counts. An answer of Front Desk may go back to what it was, when its end is undone. The time that T3 gives a row says that it changed and not which text is the newer one, for a clock may go back. */
export const isChanging = (source: string) => isFile(source) || source === 't3' || source === 'front-desk';
/**
 * By which the same thing is found again. `thing`: its own sum, and of a file, a document or a row of T3 also the one that all its
 * texts share. It stands here when all of them were last noted with one number. Another text under the same version is another
 * thing, for the version was to tell them apart, and what is not kept is lost. `more`: one for each further name of it, and for each file that came with it.
 */
export function sumsOf({ source, place, id, version, names = [], files = [], sum: text }: Named) {
  const own = [source, place, id, version, text];
  return { thing: [sum(...own), ...isChanging(source) ? [thingSum({ source, place, id })] : []], more: [...names.map((name) => sum(...own, name)), ...files.filter(isBrought).map((file) => sum(...own, 'file', file.sum))] };
}
/** What all texts of one file or row share. */
export const thingSum = ({ source, place, id }: Pick<Piece, 'source' | 'place' | 'id'>) => sum(source, place, id);
/** By which a file is found again under another name. One without words is like many others. */
export const wordsSum = ({ source, sum: text }: Pick<Piece, 'source' | 'sum'>) => sum('words', source, text);
/** By which the command and the result of a call are found, from its id. An agent's program gives an id anew in another conversation. */
export const callSum = ({ source, place }: Pick<Piece, 'source' | 'place'>, id: string) => sum('call', source, place, id);
export const nameSum = (name: string) => sum('name', name);
/** A conversation or a file, without its words. */
export const placeSum = ({ source, place }: Pick<Piece, 'source' | 'place'>) => sum(source, place);
