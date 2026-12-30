import { fieldsOf, fromJson } from '../../json.ts';
import { clientsFrom, type Client } from '../../areas/offers.ts';
import { areasOf, troubleFrom, type Areas, type Trouble } from './messages.ts';

/**
 * What the taker leaves for `records` on its computer. `at` is when it wrote this, so it tells too when the taker itself is
 * gone. `heard` is what the store said last to a beat, and `since` when it said so first, or for one that is away, when that
 * began. `brought` is when the store took something from here last, or had all that there is for it. An answered beat is no sign of that, for one with a full disk answers too. `stuck`: since then it has taken nothing of what it was offered. `busy`: at so many looks in a row somebody held T3. `waits` and `alone` are bytes: what is not in the store yet, and what of it stands nowhere else. `cards` is
 * a checksum of the cards that stood for a minute, and is for the taker itself. `t3` is when it looked through all of T3 last,
 * and `upTo` since when nothing of an area that had been seen by then waits.
 * `store` tells the store to which that went from another one, and `life` the name of its life by then.
 * `notTaken`: areas whose cards here say that this computer brings, and the store does not, each with so many conversations that stay.
 * `clients`: what the cards of clients name that stand there, or stood there and were taken away.
 * `rest` is of the newest long result there that tells something: its time, whether T3 named the file with the rest, and whether it `said` anything of that. `tools` says how far each of them is.
 * `whose` is what the person said of things in the older archive here, and `proposed` what an agent proposed for them last.
 */
export type TakersNote = { at: string; heard: string; since: string; brought?: string; stuck?: string; waits: number; alone: number; free: number; floor: number; cards: string; busy?: number; store?: string; life?: string; t3?: string; upTo: Record<string, string>; rest?: Rest; tools?: Record<string, Reached>; whose?: Areas; proposed?: { at: string; areas: Areas }; clients?: Client[]; desk?: Desk; notTaken?: NotTaken[]; trouble: Trouble };
/** Where the asking of Front Desk stands: from which moment it is asked next, under which cards that counts, when the desk last went back to a copy, and the answers of the last days that have not ended. */
export type Desk = { since: string; cards: string; wentBack?: string; open?: Record<string, { place: string; at: string; area: string; project?: string; text: string }> };
export type NotTaken = { area: string; conversations: number };
export type Rest = { at: string; named: boolean; said: boolean };
/** The store has everything of a tool up to the number `here` of this series, but for what stands under `later`: that it cannot take yet. `gone`: that waited too, and for days the tool could not give it any more. It is still asked for. `last`: the highest number that the tool has. `unread`: these numbers nobody can read, and they stay with the tool. `broke`: when it was asked for that number, it ended or hung. `older`: it is an older archive, `marks` are those of the folders into which its things went, and `whole` says that it had no more once. `nobodys`: what of it waits for an area, or stays behind. */
export type Reached = { series: string; here: number; last?: number; unread?: number[]; older?: true; whole?: true; marks?: string[]; broke?: number; later: Later[]; gone?: Later[]; nobodys?: Nobodys[] };
/** `area`: whose the tool says that it is. `id` and `version` are the tool's own names for it, and `no` is since when it cannot give this number. `passed`: a newer version is here. */
export type Later = { at: number; area?: string; id?: string; version?: number; no?: string; passed?: true };

/** A thing of no known area, as the person knows it: by its folder, its title, its computer and when it was said. */
export type Nobodys = { at: number; id: string; version: number; kind: string; program?: string; folder?: string; title?: string; computer?: string; said?: string };

/** What the taker itself needs of the note before. */
export type Before = Pick<TakersNote, 'heard' | 'since' | 'brought' | 'busy' | 'cards' | 'store' | 'life' | 't3' | 'upTo' | 'rest' | 'tools' | 'whose' | 'proposed' | 'clients' | 'desk'>;
const laterFrom = (all: unknown): Later[] => (Array.isArray(all) ? all.map(fieldsOf) : []).flatMap(({ at, area, id, version, no, passed }) => typeof at === 'number'
  ? [{ at, ...typeof area === 'string' ? { area } : {}, ...typeof id === 'string' ? { id } : {}, ...typeof version === 'number' ? { version } : {}, ...typeof no === 'string' ? { no } : {}, ...passed === true ? { passed } : {} }] : []);
const nobodysFrom = (all: unknown): Nobodys[] => (Array.isArray(all) ? all.map(fieldsOf) : []).flatMap(({ at, id, version, kind, ...more }) => {
  if (typeof at !== 'number' || typeof id !== 'string' || typeof version !== 'number' || typeof kind !== 'string') return [];
  const texts = (['program', 'folder', 'title', 'computer', 'said'] as const).flatMap((name) => typeof more[name] === 'string' ? [[name, more[name]]] : []);
  return [{ at, id, version, kind, ...Object.fromEntries(texts) as Partial<Nobodys> }];
});
function reachedFrom(one: unknown): Reached | undefined {
  const { series, here, last, unread, older, whole, marks, broke, later, gone, nobodys } = fieldsOf(one);
  return typeof series === 'string' && typeof here === 'number' && Array.isArray(later)
    ? { series, here, ...typeof last === 'number' ? { last } : {}, ...Array.isArray(unread) ? { unread: unread.filter((at) => typeof at === 'number') } : {}, ...older === true ? { older } : {}, ...whole === true ? { whole } : {}, ...Array.isArray(marks) ? { marks: marks.filter((mark) => typeof mark === 'string') } : {}, ...typeof broke === 'number' ? { broke } : {}, later: laterFrom(later), ...Array.isArray(gone) ? { gone: laterFrom(gone) } : {}, ...Array.isArray(nobodys) ? { nobodys: nobodysFrom(nobodys) } : {} } : undefined;
}
function deskFrom(one: unknown): Desk | undefined {
  const { since, cards, wentBack, open } = fieldsOf(one);
  const kept = Object.entries(fieldsOf(open)).flatMap(([id, its]) => {
    const { place, at, area, project, text } = fieldsOf(its);
    return typeof place === 'string' && typeof at === 'string' && typeof area === 'string' && typeof text === 'string' ? [[id, { place, at, area, ...typeof project === 'string' ? { project } : {}, text }] as const] : [];
  });
  return typeof since === 'string' && typeof cards === 'string' ? { since, cards, ...typeof wentBack === 'string' ? { wentBack } : {}, ...kept.length ? { open: Object.fromEntries(kept) } : {} } : undefined;
}
export function noteBefore(text: string): Before | undefined {
  const { heard, since, brought, busy, cards, store, life, t3, upTo, rest, tools, whose, proposed, clients, desk } = fieldsOf(fromJson(text));
  const ofDesk = deskFrom(desk);
  const { at, named, said } = fieldsOf(rest);
  const known = clientsFrom(clients);
  const [areas, { at: when, areas: which }] = [areasOf(whose), fieldsOf(proposed)];
  const those = areasOf(which);
  const reached = Object.entries(fieldsOf(tools)).flatMap(([tool, one]) => { const its = reachedFrom(one); return its ? [[tool, its] as const] : []; });
  return typeof heard === 'string' && typeof since === 'string' && typeof cards === 'string' ? { heard, since, cards, upTo: Object.fromEntries(Object.entries(fieldsOf(upTo)).flatMap(([area, at]) => typeof at === 'string' ? [[area, at]] : [])), ...typeof brought === 'string' ? { brought } : {}, ...typeof busy === 'number' ? { busy } : {}, ...typeof store === 'string' ? { store } : {}, ...typeof life === 'string' ? { life } : {}, ...typeof t3 === 'string' ? { t3 } : {}, ...typeof at === 'string' && typeof named === 'boolean' && (named || typeof said === 'boolean') ? { rest: { at, named, said: named || said === true } } : {}, ...reached.length ? { tools: Object.fromEntries(reached) } : {}, ...areas ? { whose: areas } : {}, ...typeof when === 'string' && those ? { proposed: { at: when, areas: those } } : {}, ...known.length ? { clients: known } : {}, ...ofDesk ? { desk: ofDesk } : {} } : undefined;
}

/** What `records` reads there. */
export type Left = Pick<TakersNote, 'at' | 'heard' | 'since' | 'waits' | 'free' | 'floor' | 'brought' | 'stuck' | 'trouble'>;
export function leftIn(text: string): Left | undefined {
  const said = fieldsOf(fromJson(text));
  const { at, heard, since, waits, free, floor, brought, stuck } = said;
  const trouble = troubleFrom(said);
  return typeof at === 'string' && typeof heard === 'string' && typeof since === 'string' && typeof waits === 'number' && typeof free === 'number' && typeof floor === 'number' && trouble ? { at, heard, since, waits, free, floor, ...typeof brought === 'string' ? { brought } : {}, ...typeof stuck === 'string' ? { stuck } : {}, trouble } : undefined;
}
