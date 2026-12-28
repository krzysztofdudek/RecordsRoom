import { fieldsOf, fromJson } from '../../json.ts';
import { clientsFrom, type Client } from '../../areas/offers.ts';
import { troubleFrom, type Trouble } from './messages.ts';

/**
 * What the taker leaves for `records` on its computer. `at` is when it wrote this, so it tells too when the taker itself is
 * gone. `heard` is what the store said last to a beat, and `since` when it said so first, or for one that is away, when that
 * began. `brought` is when the store took in what there was last. `waits` and `alone` are bytes: what is not in the store yet, and what of it stands nowhere else. `cards` is
 * a checksum of the cards that stood for a minute, and is for the taker itself. `t3` is when it looked through all of T3 last,
 * and `upTo` since when nothing of an area that had been seen by then waits.
 * `store` tells the store to which that went from another one, and `life` the name of its life by then.
 * `notTaken`: areas whose cards here say that this computer brings, and the store does not, each with so many conversations that stay.
 * `clients`: what the cards of clients name that stand there, or stood there and were taken away.
 * `rest` is of the newest long result there: its time, and whether T3 named the file with the rest.
 */
export type TakersNote = { at: string; heard: string; since: string; brought?: string; waits: number; alone: number; free: number; floor: number; cards: string; store?: string; life?: string; t3?: string; upTo: Record<string, string>; rest?: Rest; clients?: Client[]; notTaken?: NotTaken[]; trouble: Trouble };
export type NotTaken = { area: string; conversations: number };
export type Rest = { at: string; named: boolean };

/** What the taker itself needs of the note before. */
export type Before = Pick<TakersNote, 'heard' | 'since' | 'brought' | 'cards' | 'store' | 'life' | 't3' | 'upTo' | 'rest' | 'clients'>;
export function noteBefore(text: string): Before | undefined {
  const { heard, since, brought, cards, store, life, t3, upTo, rest, clients } = fieldsOf(fromJson(text));
  const { at, named } = fieldsOf(rest);
  const known = clientsFrom(clients);
  return typeof heard === 'string' && typeof since === 'string' && typeof cards === 'string' ? { heard, since, cards, upTo: Object.fromEntries(Object.entries(fieldsOf(upTo)).flatMap(([area, at]) => typeof at === 'string' ? [[area, at]] : [])), ...typeof brought === 'string' ? { brought } : {}, ...typeof store === 'string' ? { store } : {}, ...typeof life === 'string' ? { life } : {}, ...typeof t3 === 'string' ? { t3 } : {}, ...typeof at === 'string' && typeof named === 'boolean' ? { rest: { at, named } } : {}, ...known.length ? { clients: known } : {} } : undefined;
}

/** What `records` reads there. */
export type Left = Pick<TakersNote, 'at' | 'heard' | 'since' | 'waits' | 'free' | 'floor' | 'brought' | 'trouble'>;
export function leftIn(text: string): Left | undefined {
  const said = fieldsOf(fromJson(text));
  const { at, heard, since, waits, free, floor, brought } = said;
  const trouble = troubleFrom(said);
  return typeof at === 'string' && typeof heard === 'string' && typeof since === 'string' && typeof waits === 'number' && typeof free === 'number' && typeof floor === 'number' && trouble ? { at, heard, since, waits, free, floor, ...typeof brought === 'string' ? { brought } : {}, trouble } : undefined;
}
