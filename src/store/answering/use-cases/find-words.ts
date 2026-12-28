import type { MayRead } from '../../../both/areas/offers.ts';
import { foundLines, refused, type Note, type Reach, type Reason, type Result } from '../../../both/answers/offers.ts';
import type { Rest } from '../../handing/offers.ts';
import type { Reading } from '../../records/offers.ts';
import { behind, find, unpacked, type Index, type Shown, type State, type Vectors } from '../../search/offers.ts';
import { fieldsOf } from '../../../both/json.ts';
import type { Asked } from '../domain/asked.ts';
import { dueBefore, saidOf, type Meaning } from '../domain/by-meaning.ts';

const KINDS: Record<string, Result['kind']> = { t3: 'conversation', 'claude-code': 'conversation', codex: 'conversation', copilot: 'conversation', workspace: 'workspace', documents: 'document', collection: 'collection' };
export const kindOf = (source: string) => KINDS[source] ?? 'other';

/** Somebody names a collection, and the index lists its files under its id. */
function byId(question: unknown, collections: { id: string; name: string }[]) {
  const { collection } = fieldsOf(question);
  const its = collections.find(({ name }) => name === collection);
  return its ? { ...fieldsOf(question), collection: its.id } : question;
}

/** An answer before it is noted. `keys`: all that it hands out. `rest`: what goes on with it, under the key that `answer` gets for that. */
export type Found = { keys: string[]; rest?: Rest; answer(next?: string): object };

/** Without the files whose key has moved on to another place, so that one that was renamed shows once. */
export async function latest<T extends { number: number; source: string }>(reading: Reading, leave: MayRead, shown: T[]) {
  const keys = new Map((await reading.kept(leave, shown.map(({ number }) => number))).map((one) => [one.number, one.key]));
  const stays = await Promise.all(shown.map(async ({ number, source }) => {
    const key = keys.get(number);
    return source !== 'workspace' && source !== 'collection' || key === undefined || (await reading.opened(leave, key))?.number === number;
  }));
  return shown.filter((_, at) => stays[at]);
}

/** A result for each of these, with the key that opens it. Nothing when the register is made again while somebody asks. */
export async function keyed(reading: Reading, leave: MayRead, shown: { number: number }[], collections: { id: string; name: string }[] = []) {
  const kept = new Map((await reading.kept(leave, shown.map(({ number }) => number))).map((one) => [one.number, one.key]));
  if (kept.size < new Set(shown.map(({ number }) => number)).size) return undefined;
  return ({ number, program, ...one }: Shown & { without: string[] }): Result => {
    const { collection, ...its } = one;
    const named = collection === undefined ? program : collections.find(({ id }) => id === collection)?.name ?? '';
    return { ...its, key: kept.get(number)!, kind: kindOf(its.source), ...named === undefined ? {} : { with: named } };
  };
}

/** What the answer has to say of the search by meaning. */
async function meantIn({ index, vectors }: Ports, meaning: Meaning, isBroken: boolean, now: string) {
  // Of a week that cannot be read nobody knows how far it was counted.
  if (isBroken) return saidOf({ is: 'away' }, {});
  if (meaning.is === 'off') return saidOf(meaning, {});
  const due = dueBefore(meaning, now);
  try {
    const ever = await behind(index, vectors, due.ever, now);
    return saidOf(meaning, { ever, now: due.now === due.ever ? ever : await behind(index, vectors, due.now, now) });
  } catch {
    // Whatever it is, the results by words are whole and go out.
    return saidOf({ is: 'away' }, {});
  }
}

export type Ports = { index: Index; vectors: Vectors; reading: Reading };
/** How far somebody looked, with what the search by meaning adds to that. `words`: what the answer says of the words. */
export async function withMeaning(ports: Ports, reach: Reach, meaning: Meaning | undefined, numbers: Float32Array | undefined, isBroken: boolean, now: string, words: Note[] = []): Promise<Reach> {
  const meant = meaning ? await meantIn(ports, meaning.is === 'here' && !numbers ? { ...meaning, is: 'away' } : meaning, isBroken, now) : { gaps: [], notes: [] };
  const gaps = [...reach.gaps, ...meant.gaps];
  return { ...reach, looked: gaps.length ? 'part' : 'through', gaps, notes: [...reach.notes.filter(({ note }) => note !== 'left-out'), ...meant.notes, ...words, ...reach.notes.filter(({ note }) => note === 'left-out')] };
}

/** `reachOf` holds the index against the register. */
export async function findWords(ports: Ports, leave: MayRead, { question, zone, day, standing: { meaning, collections = [] } }: Asked, now: string, mark: string, reachOf: (state?: State) => Promise<Reach | Reason>): Promise<Found | Reason> {
  const { index, vectors, reading } = ports;
  const numbers = meaning?.is === 'here' ? unpacked(meaning.numbers) : undefined;
  const found = await find(index, vectors, byId(question, collections), { zone, day }, numbers);
  if (found === 'failed') return { reason: 'failed' };
  if ('refused' in found) return { keys: [], answer: () => refused(found) };
  const { results: all, state, common, notLookedFor, isBroken, ...told } = { state: undefined, ...found };
  const reach = await reachOf(state);
  if ('reason' in reach) return reach;
  const shown = await latest(reading, leave, all);
  const kept = await keyed(reading, leave, shown, collections);
  if (!kept) return { reason: 'failed' };
  const results = shown.map(kept);
  const words: Note[] = [...common.map((word): Note => ({ note: 'common-word', word })), ...notLookedFor.length ? [{ note: 'little-word' as const, words: notLookedFor }] : []];
  const looked = await withMeaning(ports, reach, meaning, numbers, isBroken, now, words);
  const finding = { ...told, results };
  return { keys: results.map(({ key }) => key), answer: () => ({ ...looked, ...finding, lines: foundLines(looked, finding, zone, mark) }) };
}
