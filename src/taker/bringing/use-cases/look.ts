import type { DiskRoom } from '../../../both/room/offers.ts';
import type { SessionFile, SourceSessions } from '../../sources/offers.ts';
import { begun, CHECKED, hereOf, linesLeft, sumOf, waitsOf, type Conversation, type Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';

/** So much of a file is read at once. */
const STEP = 256 * 1024;
/** What the taker knows of its copies while it runs. `waiting` holds the same. The copy that grew last stands last. */
export type Shelf = { copies: Map<number, Copy>; conversations: Map<string, Conversation> };
/** `files`: all that stand there. `behind`: files of which something is not in a copy, because there is no room. `unread`: so many files and folders may not be opened. `lost`: so many lines stood in a damaged copy and stand nowhere else. `missing`: the program's folder is not there. */
export type Look = { files: SessionFile[]; behind: SessionFile[]; unread: number; lost: number; missing: boolean };
type Ports = { sessions: SourceSessions; waiting: Waiting; room: DiskRoom; floor: number };

export async function keep(waiting: Waiting, { copies }: Shelf, copy: Copy, bytes?: Uint8Array) {
  const number = await waiting.keep(copy, bytes);
  if (number === 'full') return number;
  const kept = { ...copy, number };
  if (bytes?.length) copies.delete(number);
  copies.set(number, kept);
  return kept;
}

/** Nothing more is read from this copy. While its file stands, the next look begins another one. */
export const giveUp = (waiting: Waiting, shelf: Shelf, copy: Copy) => keep(waiting, shelf, { ...copy, over: true, damaged: true });

function endsIn(bytes: Uint8Array) {
  let ends = 0;
  for (let at = bytes.indexOf(10); at >= 0; at = bytes.indexOf(10, at + 1)) ends += 1;
  return ends;
}

/** Copies what has grown since the last look. It reads on where it stopped, and from the beginning when what stands there is not what it has read. */
export async function look({ sessions, waiting, room, floor }: Ports, shelf: Shelf): Promise<Look> {
  const { files, shut, missing } = await sessions.files();
  const there = new Set(files.map(({ path }) => path));
  const open = new Map([...shelf.copies.values()].filter(({ over }) => !over).map((one) => [one.path, one]));
  const behind: SessionFile[] = [];
  let unread = shut.length;

  let short = false;
  /** Whether there is room. What is in the store, and in the program's own file as well, goes before the taker stops. */
  const fits = async () => {
    if (short) return false;
    if (await room.free() >= floor) return true;
    for (const copy of [...shelf.copies.values()]) {
      const here = hereOf(copy);
      if (copy.over || here <= copy.kept || !there.has(copy.path)) continue;
      const next = { ...copy, kept: here };
      if (await waiting.letGo(next) === 'full') break;
      shelf.copies.set(copy.number, next);
    }
    await waiting.shrink();
    short = await room.free() < floor;
    return !short;
  };

  const take = async (file: SessionFile): Promise<'read' | 'behind' | 'shut'> => {
    const known = open.get(file.path);
    if (known?.stamp === file.stamp) return 'read';
    if (!await fits()) return 'behind';
    // As it is now: a part of it may just have been let go.
    let copy = shelf.copies.get(known?.number ?? 0) ?? begun(file);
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
      const next: Copy = { ...copy, read, lines: copy.lines + endsIn(fresh), stamp: ends ? file.stamp : '', head: again < CHECKED ? sumOf(got.subarray(0, CHECKED)) : copy.head, tail: sumOf(got.subarray(-CHECKED)) };
      const kept = await keep(waiting, shelf, next, fresh);
      if (kept === 'full') {
        short = true;
        return 'behind';
      }
      if (ends) return 'read';
      if (!await fits()) return 'behind';
      copy = shelf.copies.get(kept.number)!;
    }
  };
  for (const file of files) {
    const how = await take(file);
    if (how === 'behind') behind.push(file);
    if (how === 'shut') unread += 1;
  }
  // A folder that may not be opened, or a disk that is not there, hides files that nobody removed.
  const isGone = (path: string) => !missing && !there.has(path) && !shut.some((one) => path === one || path.startsWith(`${one}/`));
  if (files.length) for (const copy of open.values()) if (isGone(copy.path)) await keep(waiting, shelf, { ...shelf.copies.get(copy.number)!, over: true });

  /** Whether the file still begins and goes on as this copy of it did. Then the copy that was begun anew has all of this one. */
  const stands = async ({ path, read, head, tail }: Copy) => {
    const again = Math.min(read, CHECKED);
    const first = await sessions.read(path, 0, again);
    if (first === 'gone' || sumOf(first) !== head) return false;
    const last = await sessions.read(path, read - again, again);
    return last !== 'gone' && sumOf(last) === tail;
  };
  let lost = 0;
  const anew = new Map([...shelf.copies.values()].filter(({ over }) => !over).map((one) => [one.path, one]));
  for (const copy of [...shelf.copies.values()].filter((one) => one.damaged && waitsOf(one))) {
    // Not told before it is known.
    if (!isGone(copy.path) && !anew.get(copy.path)?.stamp) continue;
    if (!isGone(copy.path) && await stands(copy)) await keep(waiting, shelf, { ...copy, next: { ...copy.next, byte: copy.read, lines: copy.lines }, left: [] });
    else lost += linesLeft(copy);
  }
  return { files, behind, unread, lost, missing };
}
