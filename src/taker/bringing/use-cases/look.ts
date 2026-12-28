import type { SessionFile, SourceSessions } from '../../sources/offers.ts';
import { begun, CHECKED, linesLeft, settled, sumOf, waitsOf, type Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { keep, type Room, type Shelf } from './make-room.ts';

/** So much of a file is read at once. */
const STEP = 256 * 1024;
/** It is noted under this name that what lay in the program's folder on the first day has a copy. */
const FIRST_DAY = 'the first day';
/** `behind`: files of which something is not in a copy, because there is no room. `unread`: so many files and folders may not be opened. `lost`: so many lines stood in a damaged copy and stand nowhere else. `missing`: the program's folder is not there. `there`: the paths of all that stand there, when that was asked. */
export type Look = { behind: SessionFile[]; unread: number; lost: number; missing: boolean; there?: Set<string> };
type Files = Awaited<ReturnType<SourceSessions['files']>>;
/** `files`: what stands there, asked once in a look. `known`: the conversations that T3 has, or nothing when T3 could not be read. */
type Ports = { sessions: SourceSessions; waiting: Waiting; room: Room; files(): Promise<Files>; known(): Promise<Set<string> | undefined> };

function endsIn(bytes: Uint8Array) {
  let ends = 0;
  for (let at = bytes.indexOf(10); at >= 0; at = bytes.indexOf(10, at + 1)) ends += 1;
  return ends;
}

/**
 * Copies the conversations of the agent's program that T3 did not know on the first day, each to the end of its last line,
 * and from then on nothing of the program any more. A look that was broken off reads on where it stopped, and from the
 * beginning when what stands there is not what it has read.
 */
export async function look({ sessions, waiting, room, files: listed, known }: Ports, shelf: Shelf): Promise<Look> {
  const ours = () => [...shelf.copies.values()].filter(({ source }) => source === 'claude-code');
  /** The newest copy of each file. A taker that was killed may have left an older one that is over, and none behind it. */
  const newest = () => new Map(ours().toSorted((a, b) => a.number - b.number).map((one) => [one.path, one]));
  const isDone = ({ whole, damaged }: Copy) => whole === true && !damaged;
  const quiet = { behind: [], unread: 0, lost: 0, missing: false };
  const isFirst = !shelf.conversations.has(FIRST_DAY);
  if (!isFirst && [...newest().values()].every(isDone) && !ours().some(waitsOf)) return quiet;
  const { files, shut, missing } = await listed();
  const there = new Set(files.map(({ path }) => path));
  const behind: SessionFile[] = [];
  let unread = shut.length;

  // Asked after the files, so a conversation that T3 has just begun is known to it.
  const ids = isFirst ? await known() : undefined;
  if (ids) {
    const have = newest();
    const fresh = files.filter(({ path, conversation }) => !have.has(path) && !ids.has(conversation));
    for (const file of fresh) if (behind.length || await keep(waiting, shelf, begun(file)) === 'full') behind.push(file);
    // What may not be opened today, or is on a disk that is not there, is waited for.
    if (!behind.length && !shut.length && !missing && await waiting.knows(FIRST_DAY, {}) === 'known') shelf.conversations.set(FIRST_DAY, {});
  }
  const open = new Map(ours().filter(({ over }) => !over).map((one) => [one.path, one]));
  const damaged = ours().filter((one) => one.damaged && waitsOf(one));
  const last = newest();
  const wanted = files.filter(({ path }) => last.has(path) && !isDone(last.get(path)!));

  const take = async (file: SessionFile): Promise<'read' | 'behind' | 'shut'> => {
    const had = open.get(file.path);
    if (had?.stamp === file.stamp) return 'read';
    if (!await room.fits()) return 'behind';
    // As it is now: a part of it may just have been let go.
    let copy = shelf.copies.get(had?.number ?? 0) ?? begun(file);
    if (copy.read >= CHECKED) {
      const head = await sessions.read(file.path, 0, CHECKED);
      if (head === 'gone') return 'shut';
      if (sumOf(head) !== copy.head) {
        if (await keep(waiting, shelf, { ...copy, over: true }) === 'full') return 'behind';
        copy = begun(file);
      }
    }
    for (let anew = false; ;) {
      const again = Math.min(copy.read, CHECKED);
      const got = await sessions.read(file.path, copy.read - again, again + STEP);
      if (got === 'gone') return 'shut';
      // What was read last does not stand there any more, so what follows does not belong to it.
      if (sumOf(got.subarray(0, again)) !== copy.tail) {
        if (await keep(waiting, shelf, { ...copy, over: true }) === 'full') return 'behind';
        // Somebody writes it anew all the time. The next look tries again.
        if (anew) return 'read';
        anew = true;
        copy = begun(file);
        continue;
      }
      const fresh = got.subarray(again);
      const read: number = copy.read + fresh.length;
      const ends = fresh.length < STEP;
      const next: Copy = { ...copy, read, lines: copy.lines + endsIn(fresh), stamp: ends ? file.stamp : '', head: again < CHECKED ? sumOf(got.subarray(0, CHECKED)) : copy.head, tail: sumOf(got.subarray(-CHECKED)), ...ends && got.at(-1) === 10 ? { whole: true } : {} };
      const kept = await keep(waiting, shelf, next, fresh);
      if (kept === 'full') {
        room.isShort();
        return 'behind';
      }
      if (ends) return 'read';
      if (!await room.fits()) return 'behind';
      copy = shelf.copies.get(kept.number)!;
    }
  };
  for (const file of wanted) {
    const how = await take(file);
    if (how === 'behind') behind.push(file);
    if (how === 'shut') unread += 1;
  }
  // A folder that may not be opened, or a disk that is not there, hides files that nobody removed.
  const isGone = (path: string) => !missing && !there.has(path) && !shut.some((one) => path === one || path.startsWith(`${one}/`));
  if (files.length) for (const copy of open.values()) if (!copy.whole && isGone(copy.path)) await keep(waiting, shelf, { ...shelf.copies.get(copy.number)!, over: true, whole: true });

  /** Whether the file still begins and goes on as this copy of it did. Then the copy that was begun anew has all of this one. */
  const stands = async ({ path, read, head, tail }: Copy) => {
    const again = Math.min(read, CHECKED);
    const first = await sessions.read(path, 0, again);
    if (first === 'gone' || sumOf(first) !== head) return false;
    const last = await sessions.read(path, read - again, again);
    return last !== 'gone' && sumOf(last) === tail;
  };
  let lost = 0;
  const anew = new Map(ours().filter(({ over }) => !over).map((one) => [one.path, one]));
  for (const copy of damaged) {
    // Not told before it is known.
    if (!isGone(copy.path) && !anew.get(copy.path)?.stamp) continue;
    if (!isGone(copy.path) && await stands(copy)) await keep(waiting, shelf, settled(copy));
    else lost += linesLeft(copy);
  }
  return { behind, unread, lost, missing, there };
}
