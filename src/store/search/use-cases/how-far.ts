import type { Searched } from '../../../both/answers/offers.ts';
import { besideOf, lyingIn, searchedIn, type Records, type Register } from '../../records/offers.ts';
import type { Index } from '../ports/index.ts';
import type { Vectors } from '../ports/vectors.ts';
import { behind, type Behind } from './near.ts';

type Of = { records: Records; register: Register; indexOf(area: string): Index; vectors(area: string): Vectors };

/** When the first thing came that the index of this area has not, or nothing when it has them all. `never`: there is no index. */
async function missingFrom({ records, register, indexOf }: Of, area: string): Promise<string | 'never' | undefined> {
  const there = await records.areas();
  const found = await indexOf(area).look((look) => look.state());
  if (typeof found === 'string') return 'never';
  const came: string[] = [];
  for (const folder of [area, besideOf(area)].filter((one) => there.includes(one))) for (const [file, last] of Object.entries(await register.files(folder))) {
    const name = searchedIn(folder, file).file;
    const upTo = found.files[name] ?? 0;
    if (found.passed.includes(name) || last <= upTo) continue;
    const its = lyingIn(area, name);
    const next = await records.after(its.area, its.file, upTo, 1);
    if (typeof next !== 'string' && next.pieces[0]) came.push(next.pieces[0].came);
  }
  return came.toSorted()[0];
}

/** So many texts of all areas wait to be counted, as far as they can be read. */
export async function howManyWait({ records, vectors }: Pick<Of, 'records' | 'vectors'>) {
  let all = 0;
  for (const area of new Set((await records.areas()).map((folder) => searchedIn(folder, '').area))) {
    try {
      all += await vectors(area).waits();
    } catch {
      // Whatever it is, the state says that this search does not answer.
    }
  }
  return all;
}

/**
 * How far both searches have come, the worst over all areas. `meaning`: `off`, nothing when the release has no search by
 * meaning, and `ask` when it has one. Nothing when the archive holds nothing.
 */
export async function howFarSearched(of: Of, meaning: 'ask' | 'off' | undefined, now: string): Promise<Searched | undefined> {
  const areas = [...new Set((await of.records.areas()).map((folder) => searchedIn(folder, '').area))];
  if (!areas.length) return undefined;
  const words: (string | undefined)[] = [];
  const counted: (Behind | 'broken' | undefined)[] = [];
  for (const area of areas) {
    const missing = await missingFrom(of, area);
    const upTo = missing === 'never' ? undefined : missing === undefined ? now : new Date(Date.parse(missing) - 1).toISOString();
    words.push(upTo);
    if (meaning !== 'ask') continue;
    try {
      const its = await behind(of.indexOf(area), of.vectors(area), now, now);
      counted.push(upTo === undefined ? { none: true } : { ...its, upTo: its?.upTo !== undefined && its.upTo < upTo ? its.upTo : upTo });
    } catch {
      // Whatever it is, the state goes out, and says that this search does not answer.
      counted.push('broken');
    }
  }
  const worst = words.includes(undefined) ? undefined : (words as string[]).toSorted()[0];
  const said = worst === undefined ? {} : { words: worst };
  if (meaning === 'off') return { ...said, meaning: 'off' };
  if (meaning === undefined) return said;
  if (counted.includes('broken')) return { ...said, meaning: 'broken' };
  const all = counted as Behind[];
  if (all.some(({ none }) => none)) return { ...said, meaning: 'none' };
  const from = all.flatMap((one) => one.from ?? []).toSorted().at(-1);
  return { ...said, meaning: { upTo: all.map(({ upTo }) => upTo!).toSorted()[0]!, ...from === undefined ? {} : { from } } };
}
