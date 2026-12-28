import { holdsOf } from '../../../both/conversations/offers.ts';
import { FINDS_ROOM, MOST_VALUES, type Thing } from '../../../both/line/offers.ts';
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

/** A store of any release takes so many things at once. */
const MOST = 100;
/** Whether these may go with those. A short delivery always finds room at the store. A longer one holds a single line, with the commands that its results belong to. */
export const fits = (all: Pick<Item, 'size'>[], more: Pick<Item, 'size'>[]) => !all.length || all.length + more.length <= MOST && [...all, ...more].reduce((so, { size }) => so + size, 0) <= FINDS_ROOM;

/** An older archive has millions of things, and the disk of the store takes about as long over many as over few. So many of them go at once, and no more bytes: beside them another long delivery still finds some room at the store. */
export const MOST_OLDER = 450;
export const ROOM_OLDER = 8 * 1024 * 1024;
type Sized = { size: number; thing: Pick<Thing, 'names' | 'files'> };
/** At most so many values a thing has in a message: its fields, each name, and what is said of each file. */
const valuesOf = ({ thing: { names = [], files = [] } }: Sized) => 20 + names.length + 5 * files.length;
export const fitsOlder = (all: Sized[], more: Sized[]) => {
  const both = [...all, ...more];
  return !all.length || both.length <= MOST_OLDER && both.reduce((so, { size }) => so + size, 0) <= ROOM_OLDER && both.reduce((so, one) => so + valuesOf(one), 0) <= MOST_VALUES;
};
/** Whether several go together that would not in a delivery of any other source. */
export const isLarge = (all: Pick<Item, 'size'>[]) => all.length > 1 && !fits(all.slice(0, 1), all.slice(1));

/** Which of them go, and which stay until a result is there. A command goes with the first result to one of its calls. */
export function parted(all: Item[]) {
  const stays = ({ calls, free }: Item, at: number) => !free && calls.length > 0 && !all.slice(at + 1).some(({ results }) => calls.some((one) => results.includes(one)));
  return { go: all.filter((one, at) => !stays(one, at)), held: all.filter(stays).map(({ from, length, id, calls }): Left => ({ from, length, id, why: 'held', calls })) };
}
