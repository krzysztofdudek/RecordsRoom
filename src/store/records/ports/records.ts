import type { Noted, Numbered, Piece } from '../domain/piece.ts';

/**
 * Every line that came in, in files of one week and one area. An area is named by its sign. One writer holds them. A file
 * that is damaged, or may not be opened, is left as it is: nothing more goes into it, and only `after` fails over it. No
 * name that was seen or expected is given to a second file, so what is lost while a writer runs shows at the next start.
 */
export type Records = {
  /** When this returns, the piece is on the disk. `unreadable`: a text with half a character in it, which no file keeps as it is. */
  add(area: string, piece: Piece): Promise<{ number: number; file: string } | 'unreadable'>;
  /** So many pieces at most behind this number, the lowest first. It gives the words of any area without a leave, so it may never reach a reader. */
  after(area: string, number: number, most: number): Promise<Numbered[]>;
  /** The same without the words. */
  notedAfter(area: string, number: number, most: number): Promise<Noted[]>;
  /** The highest number in each file. `Infinity` for one that may not be opened: it is there, and nothing says that it lost something. */
  files(area: string): Promise<Record<string, number>>;
  /** How far files were when they were noted. One that holds less, or is gone, takes nothing in, and its name is not given again. */
  expect(area: string, files: Record<string, number>): Promise<void>;
  areas(): Promise<string[]>;
  /** Packs one file that takes nothing in any more, and says whether there was one. */
  tidy(now: string): Promise<boolean>;
};
