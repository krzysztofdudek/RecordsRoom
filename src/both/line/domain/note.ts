import { fieldsOf, fromJson } from '../../json.ts';
import type { Trouble } from './messages.ts';

/**
 * What the taker leaves for `records` on its computer. `at` is when it wrote this, so it tells too when the taker itself is
 * gone. `heard` is what the store said last to a beat, and `since` when it said so first, or for one that is away, when that
 * began. `waits` and `alone` are bytes: what is not in the store yet, and what of it stands nowhere else. `cards` is
 * a checksum of the cards that stood for a minute, and is for the taker itself. `t3` is when it looked through all of T3 last.
 */
export type TakersNote = { at: string; heard: string; since: string; waits: number; alone: number; free: number; floor: number; cards: string; t3?: string; trouble: Trouble };

/** What the taker itself needs of the note before. */
export type Before = Pick<TakersNote, 'heard' | 'since' | 'cards' | 't3'>;
export function noteBefore(text: string): Before | undefined {
  const { heard, since, cards, t3 } = fieldsOf(fromJson(text));
  return typeof heard === 'string' && typeof since === 'string' && typeof cards === 'string' ? { heard, since, cards, ...typeof t3 === 'string' ? { t3 } : {} } : undefined;
}
