import type { Before, TakersNote } from '../../../both/line/offers.ts';
/** The one small file in which the taker says how it stands, for `records` on the same computer. */
export type Note = {
  /** What the last one said, or nothing when there is none that can be read. */
  read(): Promise<Before | undefined>;
  /** In the place of the one before. A disk without room for another file has at least the room of that one, so it is written over. Without one before, nothing is written then. */
  write(note: TakersNote): Promise<void>;
};
