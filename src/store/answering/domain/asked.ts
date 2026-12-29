import { fieldsOf } from '../../../both/json.ts';
import { dayIn, zoneFrom } from '../../../both/time/offers.ts';
import type { Standing } from './how-far.ts';

/** A question on its way to the reader. `conversations`: the names of the one conversation that asks, that of T3 and that of the agent's program. `day` is the asker's. */
export type Asked = { computer: string; card: unknown; conversations: { source: string; place: string }[]; zone: string; day: string; question: unknown; standing: Standing };

const DAY = /^\d{4}-\d\d-\d\d$/;
/** The store of the same release wrote the line, but for what the asker said. */
export function askedOf(line: unknown, now: string): Asked {
  const { computer, card, conversations, zone: where, day, question, standing } = fieldsOf(line);
  const zone = zoneFrom(where);
  return {
    computer: String(computer), card, zone, question,
    conversations: (Array.isArray(conversations) ? conversations.map(fieldsOf) : []).flatMap(({ source, place }) => typeof source === 'string' && typeof place === 'string' ? [{ source, place }] : []),
    day: typeof day === 'string' && DAY.test(day) && !Number.isNaN(Date.parse(day)) ? day : dayIn(now, zone),
    standing: { since: now, bringers: [], ...fieldsOf(standing) } as Standing,
  };
}

/** What of a thing somebody wants to read. `before` and `after`: so many entries beside the opened one. `whole`: from the first one on. `exact`: only this, as its source gave it. `bytes`: the same, or the file that it is, as bytes from there on. Or `next`, what goes on with a page. */
export type Wanted = { key: string; before: number; after?: number; whole: boolean; exact: boolean; bytes?: number } | { next: string };
export function wantedFrom(question: unknown): Wanted | undefined {
  const { read, next, before = 0, after, whole = false, exact = false, bytes, ...more } = fieldsOf(question);
  const isCount = (one: unknown): one is number => typeof one === 'number' && Number.isSafeInteger(one) && one >= 0;
  if (Object.keys(more).length || !isCount(before) || after !== undefined && !isCount(after) || bytes !== undefined && !isCount(bytes) || typeof whole !== 'boolean' || typeof exact !== 'boolean') return undefined;
  if (typeof next === 'string') return read === undefined ? { next } : undefined;
  return typeof read === 'string' ? { key: read, before, ...after === undefined ? {} : { after }, whole, exact, ...bytes === undefined ? {} : { bytes } } : undefined;
}
