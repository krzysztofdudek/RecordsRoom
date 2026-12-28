import { holdsOf } from '../../../both/conversations/offers.ts';
import { FINDS_ROOM, MOST_THINGS, type Thing } from '../../../both/line/offers.ts';
import type { Left } from './copy.ts';

/** A line that may go to the store: the calls that it makes, and those whose result it holds. `size` is the most that it can take in a message. `free`: it waits for no result. */
export type Item = Left & { thing: Thing; size: number; calls: string[]; results: string[]; free: boolean };

/** The most that stands around the text of a thing, in bytes. */
export const AROUND = 1000;

export function itemOf(at: Left, thing: Thing, free: boolean): Item {
  const parts = holdsOf(thing.source, thing.text)?.parts ?? [];
  const idsOf = (kind: string) => parts.flatMap(({ is, id }) => is === kind && id !== undefined ? [id] : []);
  // A quote and a backslash become two signs there. Written out only to be measured, the lines would take as much memory again.
  return { ...at, thing, size: 2 * at.length + AROUND + JSON.stringify(thing.files ?? '').length, calls: idsOf('command'), results: idsOf('result'), free };
}

/** Whether these may go with those. A short delivery always finds room at the store. A longer one holds a single line, with the commands that its results belong to. */
export const fits = (all: Pick<Item, 'size'>[], more: Pick<Item, 'size'>[]) => !all.length || all.length + more.length <= MOST_THINGS && [...all, ...more].reduce((so, { size }) => so + size, 0) <= FINDS_ROOM;

/** Which of them go, and which stay until a result is there. A command goes with the first result to one of its calls. */
export function parted(all: Item[]) {
  const stays = ({ calls, free }: Item, at: number) => !free && calls.length > 0 && !all.slice(at + 1).some(({ results }) => calls.some((one) => results.includes(one)));
  return { go: all.filter((one, at) => !stays(one, at)), held: all.filter(stays).map(({ from, length, id, calls }): Left => ({ from, length, id, why: 'held', calls })) };
}
