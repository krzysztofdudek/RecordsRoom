import type { Mark } from '../domain/meaning.ts';

/** A place of the word index, and the checksum of each text that is counted of it, in their order. None when only words find it. */
export type Placed = { place: number; sums: string[] };
/** `part`: the how manieth text of the place. */
export type Waits = { place: number; part: number; sum: string };
/** Which places are asked for: from `first` up to `last`, and when `among` is given only these. */
export type Range = { first: number; last: number; among?: ReadonlySet<number> };

/**
 * The numbers for the search by meaning in one area, by the week in which something was said. No text stands here, only which
 * places have the one with a checksum. An equal text is counted once. Rows that another file of the model gave count as if they
 * were not there. Each call is done as a whole or not at all. `full`: the disk has no room, and nothing has changed.
 */
export type Vectors = {
  /** A week that somebody found damaged is taken from the last copy, or begun again. */
  mend(): Promise<void>;
  /** Of each week that has places here, by its Monday. */
  marks(): Promise<Record<string, Mark>>;
  placesOf(week: string): Promise<number[]>;
  /** The numbers of those that are `gone` go with them, and the `fresh` ones wait from now on, where no equal text has numbers. */
  put(week: string, gone: number[], fresh: Placed[], now: string): Promise<'full' | void>;
  /** What was taken out still stands in the free part of a file until this has written it anew. */
  anew(): Promise<'full' | void>;
  /** The latest first, each text once. */
  waiting(most: number): Promise<Waits[]>;
  /** So many texts wait. One that waits in two weeks counts twice. */
  waits(): Promise<number>;
  /** Without numbers a text is one that the model cannot take, and waits no more. */
  keep(rows: { sum: string; numbers?: Float32Array }[]): Promise<'full' | void>;
  /** The latest place before this one that waits since an earlier moment. */
  waitsBefore(place: number, since: string): Promise<number | undefined>;
  /** The first and the last place behind this one that has its numbers. */
  countedAfter(place: number): Promise<{ first: number; last: number } | undefined>;
  /** The most alike first, of equal texts the latest. `failed`: a week of them is damaged. */
  nearest(question: Float32Array, range: Range, most: number): Promise<{ place: number; part: number }[] | 'failed'>;
};
