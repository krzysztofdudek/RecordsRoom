import type { Entry } from '../domain/entry.ts';

/** Why a file of the records is passed over. */
export type Passed = 'damaged' | 'shut' | 'gone';
/** How far a file is read, the highest number in it, the highest that was ever read, and the lowest that could not be read when it was tried. */
export type Known = { upTo: number; last: number; highest: number; passed?: Passed; damaged?: number };
/** `times`: how often this was begun and not ended, this time too. */
export type Attempt = { after: number; most: number; times: number };

/**
 * The index of each area, which is named by its sign. Each call is done as a whole or not at all, and whatever was begun
 * twice stands once. An index of an earlier form is only asked, until `finish`. One that is damaged is thrown away over a
 * fault, and is begun again at the next start. `full`: the disk has no room, and nothing has changed.
 */
export type IndexWriting = {
  /** So many bytes a new one takes that stands beside the one of an earlier form, as long as it is not begun. Else none. */
  needs(area: string): Promise<number>;
  /** Whether each one that was written into still stands in its place. One that somebody took away is begun again by the next call. */
  isThere(): Promise<boolean>;
  files(area: string): Promise<Record<string, Known>>;
  /** What the records hold now, and which file is passed over. */
  note(area: string, files: Record<string, { last: number; passed?: Passed }>): Promise<'full' | void>;
  /** The file is read up to that number. `left`: pieces of it that are kept and not searched, and why. It ends the attempt, and the next one may take `most`. */
  add(area: string, file: string, upTo: number, entries: Entry[], left: { number: number; why: 'damaged' | 'failed' }[], most: number): Promise<'full' | void>;
  /** The numbers behind this one, the lowest first, of pieces that were read and in which something could not be. `add` puts them in anew. */
  unread(area: string, file: string, after: number, most: number): Promise<number[]>;
  /** The file is read again from behind this number. */
  rewind(area: string, file: string, upTo: number): Promise<'full' | void>;
  /** Each file has its own, or a piece over which the writer ends would be forgotten over another file that is tried between. */
  attempt(area: string, file: string): Promise<Attempt | undefined>;
  begin(area: string, file: string, attempt: Attempt): Promise<'full' | void>;
  numbersIn(area: string, file: string, most: number): Promise<number[]>;
  /** Takes out the entries, their words and their signs. An index of an earlier form goes as a whole. `kept`: their signs are written down, for whoever has to prove that nothing is left. */
  remove(area: string, numbers: number[], signs: 'kept' | 'dropped'): Promise<'full' | void>;
  /** The letters by which the sign of each of these is looked for in the files, also after a start, until they are let go. */
  signsOf(area: string, numbers: number[]): Promise<string[]>;
  letGo(area: string, numbers: number[]): Promise<'full' | void>;
  /** What was removed still stands in the file and its journal until this has written both anew. That it has to be done is noted, and when nothing was removed since, nothing is. */
  anew(area: string): Promise<'full' | void>;
  /** So many ms `anew` may keep the writer silent, as it is one step. 0 when nothing is to be written anew. */
  owes(area: string): Promise<number>;
  /** Gives an index that is there what an earlier release did not make in it, each in one step over all of it. */
  upgrade(area: string): Promise<void>;
  /** The file is no longer one of the records. */
  drop(area: string, file: string): Promise<'full' | void>;
  /** Nothing is missing now. Those of an earlier form go. */
  finish(area: string): Promise<'full' | void>;
};
