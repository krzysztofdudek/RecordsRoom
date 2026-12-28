/** The files that pieces name, each once in its area, under its checksum. They come in parts, and what came outlives a stop. */
export type Files = {
  /** Whether all of it is there. */
  has(area: string, sum: string): Promise<boolean>;
  /**
   * Puts these bytes behind those that are there, when they begin where those end, and says how many are there now from the
   * beginning: all of them only when they give the checksum. When they do not, none of them stays.
   */
  put(area: string, part: { sum: string; size: number; from: number; bytes: Uint8Array }): Promise<number>;
};
