/** Lines that come out in the order of their bytes, each as often as it was put in. They may be more than the memory holds. */
export type Sorting = { put(line: string): void; all(): Iterable<string> };
/** `lines` of a file and the checksum of its bytes, by which somebody sees later that it is whole. */
export type Summed = { lines: number; sum: string };
/** One folder with lists, a file of lines for each. */
export type OlderLists = {
  /** Where it really lies, whatever led there, or nothing when it is not there. */
  place(): string | undefined;
  /** Makes the folder, and takes away what a stop left half made. Before that nothing here is changed. */
  begin(): void;
  /** What it needs beside the memory lies in the same folder until all of it came out. */
  sorting(): Sorting;
  /** Writes a list. Until `settle` the one from before stands. */
  write(name: string, lines: Iterable<string>): Summed;
  /** All lists that were written get their names, once each is on the disk. `last` goes first and comes last, so where it stands all others are those that it was written with. */
  settle(last?: string): void;
  /** Whether the disk came down to its floor. From then on nothing more is written, so what was is not whole. */
  isShort(): boolean;
  /** Takes away all that was written and has no name yet. */
  drop(): void;
  /** Nothing when there is no such list. */
  read(name: string): Iterable<string> | undefined;
  /** What lies there now, counted anew. */
  summed(name: string): Summed | undefined;
};
