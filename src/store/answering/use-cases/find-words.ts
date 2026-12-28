import type { MayRead } from '../../../both/areas/offers.ts';
import { foundLines, refused, type Note, type Reach, type Reason, type Result } from '../../../both/answers/offers.ts';
import type { Rest } from '../../handing/offers.ts';
import type { Reading } from '../../records/offers.ts';
import { find, type Index, type State } from '../../search/offers.ts';
import type { Asked } from '../domain/asked.ts';

const KINDS: Record<string, Result['kind']> = { t3: 'conversation', 'claude-code': 'conversation', codex: 'conversation', copilot: 'conversation', workspace: 'workspace', documents: 'document' };
export const kindOf = (source: string) => KINDS[source] ?? 'other';

/** An answer before it is noted. `keys`: all that it hands out. `rest`: what goes on with it, under the key that `answer` gets for that. */
export type Found = { keys: string[]; rest?: Rest; answer(next?: string): object };

/** `reachOf` holds the index against the register. */
export async function findWords(index: Index, reading: Reading, leave: MayRead, { question, zone, day }: Asked, mark: string, reachOf: (state?: State) => Promise<Reach | Reason>): Promise<Found | Reason> {
  const found = await find(index, question, { zone, day });
  if (found === 'failed') return { reason: 'failed' };
  if ('refused' in found) return { keys: [], answer: () => refused(found) };
  const { results: shown, state, common, notLookedFor, ...told } = { state: undefined, ...found };
  const reach = await reachOf(state);
  if ('reason' in reach) return reach;
  const kept = new Map((await reading.kept(leave, shown.map(({ number }) => number))).map((one) => [one.number, one.key]));
  // The register is made again while somebody asks.
  if (kept.size < new Set(shown.map(({ number }) => number)).size) return { reason: 'failed' };
  const results = shown.map(({ number, program, ...one }): Result => ({ ...one, key: kept.get(number)!, kind: kindOf(one.source), ...program === undefined ? {} : { with: program } }));
  const words: Note[] = [...common.map((word): Note => ({ note: 'common-word', word })), ...notLookedFor.length ? [{ note: 'little-word' as const, words: notLookedFor }] : []];
  const looked: Reach = { ...reach, notes: [...reach.notes.filter(({ note }) => note !== 'left-out'), ...words, ...reach.notes.filter(({ note }) => note === 'left-out')] };
  const finding = { ...told, results };
  return { keys: results.map(({ key }) => key), answer: () => ({ ...looked, ...finding, lines: foundLines(looked, finding, zone, mark) }) };
}
