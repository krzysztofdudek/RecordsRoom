import type { Batch, Conversation, Copy, Noted, Word } from '../domain/copy.ts';

/** The taker's own copy of all it has read, and how far each of them was sent. One taker holds it. */
export type Waiting = {
  /** The copies in the order in which they were begun, and the words of the person by what they were said of. `aside`: so often the disk gave back nothing that could be read, and all of it was put beside for a person to look at. */
  all(): Promise<{ copies: Copy[]; conversations: Map<string, Conversation>; words: Map<string, Word>; aside: number }>;
  /** Notes how a copy stands, puts these bytes at its end, and notes these rows of its place, each by its mark: all of it or nothing. A new one has the number 0 and gets its own. `full`: the disk has no room, and nothing changed. */
  keep(copy: Copy, bytes?: Uint8Array, rows?: Map<string, Noted>): Promise<number | 'full'>;
  /** Those of these rows that were noted for a place, by their marks. */
  noted(place: string, rows: string[]): Promise<Map<string, Noted>>;
  /** What they said is noted no more, so all of them are read again. Where each was seen first stays. */
  forget(place: string): Promise<'forgotten' | 'full'>;
  knows(id: string, conversation: Conversation): Promise<'known' | 'full'>;
  /** Notes these words of the person, each in the place of the one before, and takes back those that are none any more: all of it or nothing. */
  says(words: Map<string, Word | undefined>): Promise<'said' | 'full'>;
  /** The bytes of a copy from there on, as far as they were put there at once, and none at its end. `damaged`: the disk does not give back what was written. The bytes hold until the next call. */
  read(number: number, from: number): Promise<Uint8Array | 'damaged'>;
  /** The same for whoever reads beside the one that brings. These bytes hold, and take none from the other. */
  readBeside(number: number, from: number): Promise<Uint8Array | 'damaged'>;
  /** The name that the store gave the last time something may have been lost, as it was heard last, and none at first. */
  gap(): Promise<string>;
  gapped(name: string): Promise<'noted' | 'full'>;
  /** What will be let go once it is safe, if anything was noted. */
  batch(): Promise<Batch | undefined>;
  batched(batch: Batch | undefined): Promise<'noted' | 'full'>;
  /** Notes how a copy stands. What lies before its `kept` is gone from then on, as far as nothing behind it is lost, and `shrink` takes it away. */
  letGo(copy: Copy): Promise<'gone' | 'full'>;
  /** Takes away a little of what is gone and gives its room back to the disk, as far as there is room to do it. `more`: something is left for another call. */
  shrink(): Promise<'more' | 'done'>;
};
