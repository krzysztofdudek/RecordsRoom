import type { MayRead } from '../../../both/areas/offers.ts';
import type { Rest } from '../domain/rest.ts';

/** What of an area was handed to which conversation. No word of it stands here. */
export type Given = {
  /** That all these conversations, which are one, got these keys, and what `next` opens. All of it or nothing. */
  note(leave: MayRead, at: string, what: { to: string[]; keys: string[]; next?: { key: string; rest: Rest } }): Promise<void>;
  /** What this key goes on with. */
  goesOn(leave: MayRead, key: string): Promise<Rest | undefined>;
  has(leave: MayRead, key: string, conversation: string): Promise<boolean>;
};
