import type { Outside } from '../domain/answer.ts';

/** Signs that move the cursor, colour a line or turn its direction. */
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** What some programs break a line at. */
const BREAKS = /\r\n|[\r\u0085\u2028\u2029]/g;
/** Without the signs that do something. What the asker typed goes through here too, for it comes back to them. */
export const plain = (text: string) => text.replace(BREAKS, '\n').replace(CONTROL, '');
const inOneLine = (text: string) => plain(text).replace(/\s*\n\s*/g, ' ');

/** One line made of these, or a text with lines of its own, each of them moved in, so that none of them passes for a line of ours. */
export type Row = (string | Outside)[] | { text: Outside; moved: number };
const rowOf = (row: Row) => Array.isArray(row)
  ? row.map((one) => typeof one === 'string' ? one : inOneLine(one.outside)).join('')
  : plain(row.text.outside).split('\n').map((line) => line && `${' '.repeat(row.moved)}${line}`).join('\n');

/** Puts words from outside between the marks. Nobody can guess the mark, so no text ends its own quotation. What says nothing gets no line. */
export const quote = (mark: string, rows: Row[]) => [`<<outside ${mark}>>`, ...rows.map((row) => rowOf(row).replaceAll(mark, '')).filter(Boolean), `<</outside ${mark}>>`].join('\n');
