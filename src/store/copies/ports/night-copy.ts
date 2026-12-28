import type { Failure, Kept, Night, Noted } from '../domain/night.ts';

/**
 * The copies of the whole archive, in a folder of their own. One counts, and one more is being made or waits for a word of the
 * person. What fails leaves the one that counts as it was.
 */
export type NightCopy = {
  /** The one that counts: the newest whose listing is whole. */
  last(): Promise<Night | undefined>;
  /** One that is made whole and was not taken. */
  other(): Promise<Night | undefined>;
  /** What was made before and never taken goes. The state is copied first, with what else stands beside the areas. */
  begin(): Promise<Kept[] | Failure>;
  /** Copies the next files and reads each of them back, what is kept apart after everything else. `done`: there are no more. */
  more(): Promise<Kept[] | 'done' | Failure>;
  /** The orders are copied, and the listing is written last. */
  end(night: Night): Promise<Night | Failure>;
  /** The one that was made counts from now on. The one before goes, and with it the files that nothing names any more. */
  take(): Promise<Failure | undefined>;
  /** Stands beside the archive, and not with the copies. */
  noted(): Promise<Noted>;
  /** In the place of what stood there under the same name. */
  note(what: Noted): Promise<void>;
};
