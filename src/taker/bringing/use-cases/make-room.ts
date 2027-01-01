import type { DiskRoom } from '../../../both/room/offers.ts';
import { isBrought } from '../../../both/line/offers.ts';
import { hereOf, type Conversation, type Copy, type Noted, type Word } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';

/** What the taker knows of its copies while it runs. `waiting` holds the same. The copy that grew last stands last. `files` are the copies of files that rows of T3 name, and `fresh` the checksums of those whose row is not in a copy yet. */
export type Shelf = { copies: Map<number, Copy>; files: Map<number, Copy>; fresh: Set<string>; conversations: Map<string, Conversation>; words: Map<string, Word> };

/** The checksums of the files that a row names which is not in the store. */
export const wantedOf = ({ copies, fresh }: Shelf) => new Set([...fresh, ...[...copies.values()].flatMap(({ files = [] }) => files.flatMap(({ all }) => all.filter(isBrought).map(({ sum }) => sum)))]);

export async function keep(waiting: Waiting, shelf: Shelf, copy: Copy, bytes?: Uint8Array, rows?: Map<string, Noted>) {
  const number = await waiting.keep(copy, bytes, rows);
  if (number === 'full') return number;
  const kept = { ...copy, number };
  const copies = copy.source === 'file' ? shelf.files : shelf.copies;
  if (bytes?.length) copies.delete(number);
  copies.set(number, kept);
  return kept;
}

/** So many bytes from its beginning are in the store. A file that a row still names may have to go there once more. */
export const inStoreOf = (copy: Copy, wanted: Set<string>) => copy.source !== 'file' ? hereOf(copy) : wanted.has(copy.place) ? 0 : copy.read;

/** Nothing more is read from this copy. While its file or its thread stands, the next look begins another one. */
export const giveUp = (waiting: Waiting, shelf: Shelf, copy: Copy) => keep(waiting, shelf, { ...copy, over: true, damaged: true });

export type Room = { isShort(): void; fits(more?: number): Promise<boolean> };
/** Tells before each write whether there is room. What is in the store, and `stands` with its own program as well, goes before the taker stops. For one file that is too big for the room there is, nothing else stops. */
export function roomFor({ waiting, room, floor }: { waiting: Waiting; room: DiskRoom; floor: number }, shelf: Shelf, stands: (copy: Copy) => Promise<boolean>): Room {
  let short = false;
  return {
    /** A write has just found no room. */
    isShort: () => { short = true; },
    fits: async (more = 0) => {
      if (short) return false;
      if (await room.free() >= floor + more) return true;
      const wanted = wantedOf(shelf);
      for (const copy of [...shelf.copies.values(), ...shelf.files.values()]) {
        const isFile = copy.source === 'file';
        const here = inStoreOf(copy, wanted);
        // Half a file is what a taker left that was killed.
        const isHalf = isFile && !copy.whole;
        if (copy.over || here <= copy.kept || !isHalf && !await stands(copy)) continue;
        const next = { ...copy, kept: here };
        if (await waiting.letGo(next) === 'full') break;
        (isFile ? shelf.files : shelf.copies).set(copy.number, next);
      }
      while (await waiting.shrink() === 'more');
      const free = await room.free();
      short = free < floor;
      return free >= floor + more;
    },
  };
}
