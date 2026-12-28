import type { Left } from '../../../both/line/offers.ts';
/** What the taker of this computer wrote down last. */
export type OwnNote = {
  /** Nothing when there is none that can be read. */
  read(): Promise<Left | undefined>;
};
