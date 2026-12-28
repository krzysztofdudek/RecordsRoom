import type { Reported } from '../../../both/line/offers.ts';
/** What each computer reported last of how far it is, so that a store knows it again after a start. */
export type Computers = {
  all(): Promise<Record<string, Reported>>;
  /** In the place of what this one said before. */
  note(computer: string, said: Reported): Promise<void>;
};
