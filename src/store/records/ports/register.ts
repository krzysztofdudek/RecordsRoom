/** What a reader needs of a piece without a look at it: what opens it and its conversation, in which file it lies, when it came and from where. */
export type Kept = { number: number; key: string; within?: string; file: string; came: string; computer: string; /** The sums of the calls whose command or result it holds. */ calls?: string[] };
/** Which things stand in an area, and the highest number that each file of its records had when they were noted. It is complete up to the highest of these. */
export type Register = {
  /** The highest number that was noted for this sum. */
  numberOf(area: string, sum: string): Promise<number | undefined>;
  /** What opens the piece of this number, and the last piece that this key opens. */
  keyOf(area: string, number: number): Promise<string | undefined>;
  lastOf(area: string, key: string): Promise<number | undefined>;
  /** All of them or none. `isMore`: others stand in the records that it does not know yet, and whoever reads it is told so. */
  add(area: string, things: { sum: string; number: number; file: string }[], pieces?: Kept[], isMore?: boolean): Promise<void>;
  /** From here on what is added may wait for `settle`, and only this writer sees it before. A stop loses what waits. */
  hold(): Promise<void>;
  /** When this returns, all that was added is on the disk. */
  settle(): Promise<void>;
  /** The pieces that hold a part of one of these calls, by the files in which they lie. */
  withCalls(area: string, calls: string[]): Promise<{ file: string; numbers: number[] }[]>;
  /** The highest number that was noted in this file but for these, or 0. */
  highestIn(area: string, file: string, without: number[]): Promise<number>;
  /** Forgets these pieces of a file, with their sums and calls, whose highest number is this one then. */
  remove(area: string, file: string, gone: { number: number; sums: string[] }[], upTo: number): Promise<void>;
  files(area: string): Promise<Record<string, number>>;
  /** Nobody stopped in the middle of making it. */
  isMade(area: string): Promise<boolean>;
  /** Forgets everything, but for the keys and the calls of what stands in the `damaged` files and when each computer brought something last. */
  clear(area: string, damaged?: string[]): Promise<void>;
};
