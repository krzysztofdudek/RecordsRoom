/** An area in which a place stands, and which computer brought it there first. */
export type Stands = { area: string; computer: string };
/** In which areas each place stands. Without words. A conversation that went to another area stands in both. */
export type Places = {
  /** In the order in which it came to them. */
  of(sum: string): Promise<Stands[]>;
  /** All of them or none. In an area where it is known a place stays as it was. */
  add(area: string, places: { sum: string; computer: string; number: number }[]): Promise<void>;
  /** From here on what is added may wait for `settle`, and only this writer sees it before. A stop loses what waits. */
  hold(): Promise<void>;
  /** When this returns, all that was added is on the disk. */
  settle(): Promise<void>;
  upTo(area: string): Promise<number>;
};
