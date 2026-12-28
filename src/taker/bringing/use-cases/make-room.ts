import type { DiskRoom } from '../../../both/room/offers.ts';
import { hereOf, type Conversation, type Copy, type Noted } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';

/** What the taker knows of its copies while it runs. `waiting` holds the same. The copy that grew last stands last. */
export type Shelf = { copies: Map<number, Copy>; conversations: Map<string, Conversation> };

export async function keep(waiting: Waiting, { copies }: Shelf, copy: Copy, bytes?: Uint8Array, rows?: Map<string, Noted>) {
  const number = await waiting.keep(copy, bytes, rows);
  if (number === 'full') return number;
  const kept = { ...copy, number };
  if (bytes?.length) copies.delete(number);
  copies.set(number, kept);
  return kept;
}

/** Nothing more is read from this copy. While its file or its thread stands, the next look begins another one. */
export const giveUp = (waiting: Waiting, shelf: Shelf, copy: Copy) => keep(waiting, shelf, { ...copy, over: true, damaged: true });

export type Room = { isShort(): void; fits(): Promise<boolean> };
/** Tells before each write whether there is room. What is in the store, and `stands` with its own program as well, goes before the taker stops. */
export function roomFor({ waiting, room, floor }: { waiting: Waiting; room: DiskRoom; floor: number }, { copies }: Shelf, stands: (copy: Copy) => Promise<boolean>): Room {
  let short = false;
  return {
    /** A write has just found no room. */
    isShort: () => { short = true; },
    fits: async () => {
      if (short) return false;
      if (await room.free() >= floor) return true;
      for (const copy of [...copies.values()]) {
        const here = hereOf(copy);
        if (copy.over || here <= copy.kept || !await stands(copy)) continue;
        const next = { ...copy, kept: here };
        if (await waiting.letGo(next) === 'full') break;
        copies.set(copy.number, next);
      }
      await waiting.shrink();
      short = await room.free() < floor;
      return !short;
    },
  };
}
