/**
 * The files that pieces name, each once in its area, under its checksum. They come in parts, and what came outlives a stop. All
 * parts lie in the folder of the area for what is kept apart. Only a whole file that was looked through and holds no ID number goes to the area.
 * In the place of a picture a smaller form may stand. Then all of the original is there, as far as anybody who brings it is told.
 */
export type Files = {
  /** Whether all of it is there, as it came or smaller. An area does not tell of one that is kept apart. */
  has(area: string, sum: string): Promise<boolean>;
  /** So many bytes of a whole file at most, from there on, as it came. An area does not give one that is kept apart, and what is kept apart may name one that lies in the area. */
  read(area: string, sum: string, from: number, most: number): Promise<Uint8Array | undefined>;
  /** Takes a whole file that stands in the area to what is kept apart there. */
  setApart(area: string, sum: string): Promise<void>;
  /**
   * Puts these bytes behind those that are there, when they begin where those end, and says how many are there now from the
   * beginning: all of them only when they give the checksum, kept apart or not. When they do not, none of them stays. `apart`:
   * they stay in the folder for what is kept apart, whatever stands in them, and one that is there already goes to it.
   */
  put(area: string, part: { sum: string; size: number; from: number; bytes: Uint8Array; apart?: true }): Promise<number>;
  /**
   * For whoever names a picture that has to stay as it came. True when only a smaller form of it stands, in the area or in what
   * is kept apart in it: then none of the original is there until it came whole again, which takes the place of the smaller one.
   */
  askWhole(area: string, sum: string): Promise<boolean>;
  /** The files of one folder that stand as they came and were never begun. */
  originals(folder: string): Promise<{ sum: string; size: number }[]>;
  /** Notes that work on this one was begun, so that it is never begun again. */
  mark(folder: string, sum: string): Promise<void>;
  unmark(folder: string, sum: string): Promise<void>;
  /** The new file that was made beside the original takes its place, and then the original goes, and the mark. Says its size. */
  swap(folder: string, sum: string): Promise<number>;
};
