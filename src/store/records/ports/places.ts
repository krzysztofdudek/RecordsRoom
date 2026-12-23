/** In which area each place stands, and which computer brought it first. Without words. */
export type Places = {
  of(sum: string): Promise<{ area: string; computer: string } | undefined>;
  /** All of them or none. A place that is known stays as it was. */
  add(area: string, places: { sum: string; computer: string; number: number }[]): Promise<void>;
  upTo(area: string): Promise<number>;
};
