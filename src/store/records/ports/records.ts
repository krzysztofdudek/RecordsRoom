import type { Chance } from '../../../both/time/offers.ts';
import type { Count } from '../domain/count.ts';
import type { Seal } from '../domain/key.ts';
import type { Noted, Numbered, Piece, Read } from '../domain/piece.ts';

/**
 * Every line that came in, in files of one week and one area. An area is named by its sign. One writer holds them. A file
 * that is damaged, or may not be opened, is left as it is: nothing more goes into it. No name that was seen or expected is given
 * to a second file, so what is lost while a writer runs shows at the next start, and so does what was mended.
 */
export type Records = {
  /** With what the keys of this archive are made. It is made once, by chance and from the name of the store's computer, and goes with the archive wherever that goes. */
  seal(chance: Chance, computer: string): Promise<Seal>;
  /** The mark of the folder in this area for what an older archive hands over, made by chance when there is none. It goes with the folder, so whoever knows it can tell that this one is gone. */
  mark(area: string, chance: Chance): Promise<string>;
  /** All of them, as they were at the start or were made since. */
  marks(): Promise<string[]>;
  /** The number that was given last. All that has a higher one comes in later. */
  last(): Promise<number>;
  /** From here on what is added may wait for `settle`, and a stop loses it: never a piece without those that were added behind it, so what is left is always a beginning. A file that is found damaged while pieces wait in it is a fault. */
  hold(): Promise<void>;
  /** When this returns, all that was added is on the disk. */
  settle(): Promise<void>;
  /** When this returns and nothing is held, the piece is on the disk. `unreadable`: a text with half a character in it, which no file keeps as it is. */
  add(area: string, piece: Piece): Promise<{ number: number; file: string } | 'unreadable'>;
  /** So many pieces of one file at most behind this number, the lowest first, and no more once their texts have `room` bytes. It gives the words of any area without a leave, so it may never reach a reader. */
  after(area: string, file: string, number: number, most: number, room?: number): Promise<Read | 'damaged' | 'shut' | 'gone'>;
  /** The number behind this one in that file, without a look at its piece. */
  numberAfter(area: string, file: string, number: number): Promise<number | undefined>;
  /** What came in behind this number in all files, without the words. */
  notedAfter(area: string, number: number, most: number): Promise<Noted[]>;
  /** The highest number in each file. `Infinity` for one that may not be opened: it is there, and nothing says that it lost something. */
  files(area: string): Promise<Record<string, number>>;
  /** Like `files`, or nothing when a file of this area cannot be read, and so nobody knows all that is in it. */
  all(area: string): Promise<Record<string, number> | undefined>;
  /** Looks once more at the files of this area that could not be opened, for why that was may have passed. */
  again(area: string): Promise<void>;
  /** The checksums of the files that these pieces name, by what stands beside their words, also when those are damaged. Nothing when one of them no longer says it. */
  namedBy(area: string, file: string, numbers: number[]): Promise<string[] | undefined>;
  /** How far files were when they were noted. One that holds less, or is gone, takes nothing in, and its name is not given again. */
  expect(area: string, files: Record<string, number>): Promise<void>;
  /** Of each area, and of what is kept apart in it. Behind all of these comes what an older archive handed over, so that whoever goes through them is at that last. */
  areas(): Promise<string[]>;
  /** The pieces of one file with these numbers. What waits is settled first. It gives words without a leave too. */
  these(area: string, file: string, numbers: number[]): Promise<Numbered[]>;
  /** Writes the file anew without these, and it takes nothing in any more. What waits is settled first. False while somebody reads the old one, and then nothing changed. */
  remove(area: string, file: string, numbers: number[]): Promise<boolean>;
  /** How many of each computer and month `remove` has taken out of this file. */
  taken(area: string, file: string): Promise<Count[]>;
  /** Packs one file that takes nothing in any more, and says whether there was one. `more`: none was packed yet, and it is to be asked again, so that no one call takes longer than one file does. */
  tidy(now: string): Promise<boolean | 'more'>;
  /** An older archive comes in for many weeks at once, and none of them would be packed for a day. So as long as the files of older archives hold more than so many bytes that are not packed, this packs the largest of them, and says whether it did. What waits is settled first. */
  press(room: number): Promise<boolean>;
};
