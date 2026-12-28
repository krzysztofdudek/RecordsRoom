import type { Joined } from '../../../both/line/offers.ts';
/** To which store this computer belongs. The taker and `records` both read it. */
export type OwnStore = {
  /** Nothing while it has joined none. Without a `host` the store runs on this computer. */
  read(): Promise<Joined | { certificate: string } | undefined>;
  /** The folder that a setting names for the archive of this computer, when that is not there. Its store has no key then, and answers nobody. */
  gone(): Promise<string | undefined>;
  /** From now on that one, and no other. It is on the disk when this returns, whole or not at all. */
  join(to: Joined): Promise<void>;
};
