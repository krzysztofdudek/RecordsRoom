import { createHash } from 'node:crypto';
import { BEGINNING, type At, type SessionFile } from '../../sources/offers.ts';

/** A line that was passed on the way and is not settled yet: a command without its result, or what the store said to it. `at`: since when a command is held. */
export type Left = { from: number; length: number; id: string; why: 'held' | 'too-long' | 'refused'; calls?: string[]; at?: string };
/**
 * What was read of one file, until it was cut, written anew or removed: then nothing comes to this copy any more, and the file
 * begins another one. `head` and `tail` are the sums of its first bytes and of the last that were read. `next` is the first
 * line that nobody sent yet, and `lines` how many were read in all. What lies before `kept` was let go. `damaged`: the disk did not give back what was written, so
 * nothing more is sent from here, and the file is read again while it stands.
 */
export type Copy = { number: number; path: string; conversation: string; place: string; stamp: string; read: number; head: string; tail: string; over: boolean; kept: number; next: At; lines: number; left: Left[]; damaged?: boolean };
/** `folder` is the one in which it began, and `area` the one that the store named last. */
export type Conversation = { folder?: string; area?: string };

/** So many bytes tell whether a file still begins, and goes on, as it was read. */
export const CHECKED = 4096;
export const sumOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export const begun = ({ path, conversation, place }: SessionFile): Copy => ({ number: 0, path, conversation, place, stamp: '', read: 0, head: sumOf(new Uint8Array()), tail: sumOf(new Uint8Array()), over: false, kept: 0, next: BEGINNING, lines: 0, left: [] });

/** So many bytes of it are not in the store. */
export const waitsOf = ({ read, next, left }: Copy) => left.reduce((so, { length }) => so + length, read - next.byte);
/** So many lines of it are not in the store. */
export const linesLeft = ({ lines, next, left }: Copy) => lines - next.lines + left.length;
/** Everything before this byte is in the store. */
export const hereOf = ({ next, left }: Copy) => Math.min(next.byte, ...left.map(({ from }) => from));
