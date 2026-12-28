import type { Staying } from '../../areas/offers.ts';

/** Folders of this computer, the one with the most conversations first. */
type Folders = string[];
/**
 * What `records check` finds. `works`: it brought something `last` at that moment. `new`: the taker has written nothing down yet. Broken is `silent`: the taker there does not answer, and it wrote last at that moment. `unread`:
 * T3 cannot be read. `cuts`: T3 names no file for the rest of a long result. `deletes`: it is set to delete old commands and their
 * results. `refused`: the store takes nothing, for this reason. `stands still`: the archive does.
 *
 * The person is waited for when the store is `away`, `bytes` wait and there is room for `room` more, `until` a moment that nobody
 * knows better. `lost`: from this day on. `doubt`: conversations stay, by the reason. `first`: nobody has chosen a passphrase, and
 * `state`: something stands there for them.
 */
export type Health =
  | { is: 'works'; why: 'works'; last?: string }
  | { is: 'new'; why: 'new' }
  | { is: 'broken'; why: 'silent'; since?: string }
  | { is: 'broken'; why: 'unread'; how: 'changed' | 'busy' | 'unreadable' | 'missing'; since?: string }
  | { is: 'broken'; why: 'cuts' | 'deletes' | 'stands still' }
  | { is: 'broken'; why: 'refused'; lines: string[] }
  | { is: 'person'; why: 'away'; since: string; bytes: number; room: number; until?: string }
  | { is: 'person'; why: 'lost'; from: string }
  | { is: 'person'; why: 'doubt'; stays: Staying[]; claimed: Folders; unsure: Folders; ofNoArea: Folders; moved: { from: string; to: string; since: string; until: string }[] }
  | { is: 'person'; why: 'first' | 'state' };
