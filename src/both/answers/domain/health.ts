import type { Elsewhere } from './answer.ts';
import type { Staying } from '../../areas/offers.ts';

/** Folders of this computer, the one with the most conversations first. */
type Folders = string[];
/**
 * What `records check` finds. `works`: the store took something `last` at that moment, or had all of it, and has been `away` since that one. `new`: the taker has written nothing down yet. Broken is `silent`: the taker there does not answer, and it wrote last at that moment. `unread`:
 * T3 cannot be read. `cuts`: T3 names no file for the rest of a long result. `deletes`: it is set to delete old commands and their
 * results. `takes nothing`: the store has taken nothing in since then, and `isOwn` says that it stands on this computer. `no-key` and `stranger`: `adds` is what somebody types there. `not there` and `stands still`: the archive on this computer is, and `archive gone`: it is not in the folder that a setting names.
 *
 * The person is waited for when the store is `away`, `bytes` wait and there is room for `room` more, `until` a moment that nobody
 * knows better. `lost`: from this day on. `doubt`: conversations stay, by the reason, and it `works` when nobody can do anything for them yet. `folders` are for the person alone, and of those that are `gone` three stand for all. `not let`: the store does not let this computer bring so many of their own. `two take the rest`: more than one card here takes the rest. `kept`: so many things are too long or cannot be read. `late`: something of so many was offered to the store then, and it has not taken it. `older waits`: nothing more comes in from the older archive on this computer, because `free` bytes are free where it `needs` so many, or what the person wrote is no number. `desk`: Front Desk does not give its answers to this computer, or so many words to its coordinator wait here without an area. `elsewhere`: another computer counts new texts for the search by meaning. `first`: nobody has chosen a passphrase, and
 * `state`: something stands there for them.
 */
export type Health =
  | { is: 'works'; why: 'works'; last?: string; away?: string; waits?: number }
  | { is: 'new'; why: 'new' }
  | { is: 'broken'; why: 'silent'; since?: string }
  | { is: 'broken'; why: 'unread'; how: 'changed' | 'busy' | 'unreadable' | 'missing'; since?: string }
  | { is: 'broken'; why: 'cuts' | 'deletes' | 'clock-off' | 'key-taken-back' | 'too-old' | 'store-too-old' | 'not there' | 'stands still' }
  | { is: 'broken'; why: 'takes nothing'; since: string; isOwn?: true }
  | { is: 'broken'; why: 'late'; conversations: number; since: string; isOwn?: true }
  | { is: 'broken'; why: 'no-key'; adds: string }
  | { is: 'broken'; why: 'stranger'; at: string; adds: string }
  | { is: 'broken'; why: 'unanswered'; lines: string[] }
  | { is: 'broken'; why: 'archive gone'; folder: string }
  | { is: 'person'; why: 'away'; since: string; bytes: number; room: number; until?: string }
  | { is: 'person'; why: 'lost'; from: string }
  | { is: 'person' | 'works'; why: 'doubt'; stays: Staying[]; folders?: { claimed: Folders; unsure: Folders; gone?: { folders: Folders; many: number }; ofNoArea: Folders; moved: { from: string; to: string; since: string; until: string }[] } }
  | { is: 'person'; why: 'not let'; conversations: number }
  | { is: 'person'; why: 'two take the rest' }
  | { is: 'person'; why: 'older waits'; free: number; needs?: number }
  | { is: 'works'; why: 'desk'; refused?: true; waits?: number }
  | { is: 'works'; why: 'kept'; tooLong: number; unread: number }
  | ({ is: 'works'; why: 'elsewhere' } & { there: Elsewhere })
  | { is: 'person'; why: 'first' | 'state' };
