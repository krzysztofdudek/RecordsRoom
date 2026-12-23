import { createHash } from 'node:crypto';

/** What a source gave at once. `computer` is the one the key named, `came` when the store took it. */
export type Piece = {
  source: string; place: string; id: string; version: string;
  computer: string; said?: string; came: string; names?: string[]; text: string;
};
export type Numbered = Piece & { number: number };
/** What the register and the places note of a piece. `file` is the week and its part, such as `2026-12-14.1`. */
export type Noted = Pick<Piece, 'source' | 'place' | 'id' | 'version' | 'computer'> & { number: number; file: string };

const sum = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
/** By which the same thing is found again. */
export const thingSum = ({ source, place, id, version }: Pick<Piece, 'source' | 'place' | 'id' | 'version'>) => sum(source, place, id, version);
/** A conversation or a file, without its words. */
export const placeSum = ({ source, place }: Pick<Piece, 'source' | 'place'>) => sum(source, place);
