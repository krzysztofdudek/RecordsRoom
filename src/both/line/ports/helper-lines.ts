import type { MayRead } from '../../areas/offers.ts';
import type { ENDED, Told } from '../domain/lines.ts';

/** A program that the store speaks with in lines. `ask` gives `ENDED` when the program ended before it answered, also when it could not be started, and the next call starts it again, once the old one is gone. */
export type Helper = { ask(line: unknown): Promise<unknown>; end(): void };
export type HelperLines = {
  /** `spoken` comes back once the writer that runs, or is being started, has told something. For one that ends without a word it never does. */
  writer: Helper & { spoken(): Promise<void> };
  /** A reader of the area that the leave is for, one for each `seat`. It gets the area at its start, and no question names one. */
  reader(leave: MayRead, seat?: number): Helper;
  /** Writes the lists of an older archive. */
  lists: Helper;
  /** Hears what the writer tells at its start and after each change. Comes back when the first has been heard, or with `ENDED` when the writer ended before that. */
  told(hear: (said: Told) => void): Promise<typeof ENDED | undefined>;
};
