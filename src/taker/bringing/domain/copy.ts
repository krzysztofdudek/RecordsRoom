import { createHash } from 'node:crypto';
import type { Found } from '../../../both/areas/offers.ts';
import type { T3File } from '../../../both/conversations/offers.ts';
import type { FileOf } from '../../../both/line/offers.ts';
import { BEGINNING, type At, type SessionFile, type Thread } from '../../sources/offers.ts';

/** A line that was passed on the way and is not settled yet: a command without its result, or what the store said to it. `unsure`: nobody knows in which area it was said. `given`: the row of a thread, with what it was given in another area. `place`: nobody knows whose the file is that it names, by the name of that file. `at`: since when a command is held, or since when the store was offered this and has not taken it. */
export type Left = { from: number; length: number; id: string; why: 'held' | 'too-long' | 'refused' | 'unsure' | 'given' | 'place'; calls?: string[]; at?: string; file?: string };
/** Where a file lay when it was fetched, by all names of that place, and what Git said of its folder. */
export type Lay = { names: string[]; found: Exclude<Found, 'gone' | 'unknown'> };
/**
 * What was read of one file or one thread. Of a file nothing comes to this copy any more once it was cut, written anew or
 * removed, and then the file begins another one, or once it was read to its end, which makes it `whole`. `head` and `tail` are
 * the sums of its first bytes and of the last that were read. Of a thread each row that is new or another one now stands as a
 * line at the end, and in another project it has another copy. `next` is the first line that nobody sent yet,
 * and `lines` how many were read in all. What lies before `kept` was let go. `damaged`: the disk did not give back what was
 * written, so nothing more is sent from here, and the file or the thread is read again while it stands.
 */
export type Copy = {
  number: number; source: Source; path: string; conversation: string; place: string; stamp: string; read: number; head: string; tail: string; over: boolean; kept: number; next: At; lines: number; left: Left[];
  damaged?: boolean; whole?: true;
  /** From this byte on nothing ever counts as safe: a line there that the store could not take into what it keeps, or what may have been lost by the store after it was sent. */
  unheld?: number;
  /** What lies before this byte was let go because it was safe. */
  safe?: number;
  /** Since then the store was offered the first of what nobody sent yet, and has not taken it. */
  refused?: string;
  /** The rows that are too long for any delivery as they are now. They were not read, and nothing of them is here. */
  long?: string[];
  /** The folder of the project in which the thread was, and how that is called. */
  folder?: string;
  project?: string;
  /** T3 named a move of the thread before this copy got anything, so each thing in it says itself where it was said. */
  moved?: true;
  /** Marks of what the thread was given, such as its title, before it came here from another project. */
  given?: string[];
  /** It holds words of which T3 does not say in which project they were said: the conversations before and behind them, and the time between. `among`: the folders of all projects, when the thread may have been in any of them. */
  between?: { from: string; to: string; since: string; until: string; among?: string[] };
  /** What became of the files that a row names, by the first byte of its line, until the row is in the store. */
  files?: { from: number; all: FileOf[] }[];
  /** It goes to another store than before, and nobody has looked yet which files its rows name. */
  again?: true;
  /** So many of its lines were let go before it went to another store. That one gets them only when the file or the thread still stands, from another copy. */
  lacks?: number;
  /** This is the copy of such a file, and `place` its checksum once it is `whole`. It goes to the store in parts, each beside a row that names it. */
  file?: T3File;
  /** Of a file that an agent chose, unless nobody could tell. Its folder may be gone when it is sent. */
  lay?: Lay;
};
export type Source = 'claude-code' | 't3' | 'file';
/** `folder` is the one in which it began, and `area` the one that the store named last. `earlier`: that was another store than the one of now. Of a thread that moved, `project` is the one in which the last look found it, and `changes` how many of its changes were seen. */
export type Conversation = { folder?: string; area?: string; earlier?: true; project?: string; changes?: number };
/** What the person said of a conversation, or of a file that it names, and when: into which `area` it goes, and without one that it stays here. */
export type Word = { area?: string; at: string };
/**
 * What will be let go once it is safe: of each of `rows`, copies of threads, so many bytes from its beginning, and each of
 * `files`, copies of files, whole. All of it was in the store when the batch was made. `ask`: files of which the store has not
 * said yet that it has them. `after`: so many nights the store had begun after all that.
 */
export type Batch = { rows: [number, number][]; files: number[]; ask: number[]; after?: number };

/** By this a word is noted: for a conversation, or for these files that it names. */
export const wordKey = (conversation: string, ...files: string[]) => JSON.stringify([conversation, ...files]);
/** A row of a thread that was seen: in which stay of it first, and by a mark what it said when it was taken into the copy. Before that, `says` is empty. */
export type Noted = { stay: string; says: string };

/** So many bytes tell whether a file still begins, and goes on, as it was read. */
export const CHECKED = 4096;
export const sumOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
/** Enough of a sum to tell the rows of one thread apart, and what they said. */
export const markOf = (text: string) => createHash('sha256').update(text).digest('base64url').slice(0, 11);

const EMPTY = { number: 0, stamp: '', read: 0, head: sumOf(new Uint8Array()), tail: sumOf(new Uint8Array()), over: false, kept: 0, next: BEGINNING, lines: 0 };
export const begun = ({ path, conversation, place }: SessionFile): Copy => ({ ...EMPTY, source: 'claude-code', path, conversation, place, left: [] });
/** A thread in one project. What was said there stays in that area, whatever becomes of the thread. */
export const stayOf = ({ id, project }: Pick<Thread, 'id' | 'project'>) => `${id} ${project}`;
export const begunThread = ({ id }: Thread, conversation: string): Copy => ({ ...EMPTY, source: 't3', path: `t3/${id}`, conversation, place: id, left: [] });

export const begunFile = (path: string, file: T3File, lay?: Lay): Copy => ({ ...EMPTY, source: 'file', path, conversation: '', place: '', file, ...lay ? { lay } : {}, left: [] });

/** So many bytes of it are not in the store. */
export const waitsOf = ({ read, next, left }: Copy) => left.reduce((so, { length }) => so + length, read - next.byte);
/** So many lines of it are not in the store. */
export const linesLeft = ({ lines, next, left }: Copy) => lines - next.lines + left.length;
/** Everything before this byte is in the store. */
export const hereOf = ({ next, left }: Copy) => Math.min(next.byte, ...left.map(({ from }) => from));
/** Without the files of the rows that nobody sends any more. */
export function pending({ files, ...copy }: Copy): Copy {
  const all = files?.filter(({ from }) => from >= copy.next.byte || copy.left.some((one) => one.from === from));
  return { ...copy, ...all?.length ? { files: all } : {} };
}
/** As if nothing of it had been sent, for another store. What is left of one that was partly let go is sent too, and nothing more comes to it: while its file or its thread stands, another copy gets all of it. `gone`: so many lines were let go. `isSafe`: the store has those, for it is the same one, which went back to a copy of itself, and they were safe. */
export function unsent(copy: Copy, gone = 0, isSafe = false): Copy {
  if (copy.source === 'file' || copy.damaged || !copy.next.byte && !copy.left.length) return copy;
  const { files: _, refused: __, whole, ...about } = copy;
  return { ...about, next: { ...BEGINNING, byte: copy.kept, lines: gone }, left: [], ...copy.source === 't3' ? { again: true } : {}, ...copy.kept ? { over: true, lacks: isSafe ? 0 : gone } : whole ? { whole } : {} };
}
/** Something of it is in no copy here that can be read, so its file or its thread is read again while it stands. */
export const isSpoiled = (copy: Copy) => copy.lacks !== undefined || copy.damaged === true && waitsOf(copy) > 0;
/** So many of its lines stand nowhere else when that does not stand any more. */
export const lostOf = (copy: Copy) => (copy.lacks ?? 0) + (copy.damaged && waitsOf(copy) ? linesLeft(copy) : 0);
/** Nothing of it is waited for any more. */
export const settled = ({ long: _, files: __, lacks: ___, refused: ____, ...copy }: Copy): Copy => ({ ...copy, next: { ...copy.next, byte: copy.read, lines: copy.lines }, left: [] });
