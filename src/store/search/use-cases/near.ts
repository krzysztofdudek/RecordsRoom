import { dawnOf, isAlike, weekFrom } from '../domain/meaning.ts';
import { placesWithin } from '../domain/entry.ts';
import { sieveOf, type Asked } from '../domain/question.ts';
import type { Index } from '../ports/index.ts';
import type { Vectors } from '../ports/vectors.ts';

/** More than fit in an answer, for a conversation has no more than its share, and what T3 and the agent's program both have stands once. */
const MOST = 200;

/** What is the closest in meaning to a question with these numbers, among what its filters let through. */
export async function near(index: Index, vectors: Vectors, { filters }: Asked, question: Float32Array) {
  const sieve = sieveOf(filters.values());
  const { first, last, more } = placesWithin(sieve.from, sieve.to);
  const among = sieve.about.length || more ? await index.look((look) => ({ places: look.places(sieve) })) : undefined;
  if (typeof among === 'string') return [];
  return vectors.nearest(question, { first, last, ...among ? { among: new Set(among.places) } : {} }, MOST);
}

/** How far the search by meaning has come, as moments. `upTo`: what was said later is not counted, and `from`: what was said before that. `none`: nothing is yet. */
export type Behind = { none?: true; upTo?: string; from?: string };
/**
 * What is not counted although it came before that moment, or all of it when nothing is. What the index lists and nobody holds against it yet counts as well.
 * Nothing when all of it is counted.
 */
export async function behind(index: Index, vectors: Vectors, before: string, now: string): Promise<Behind | undefined> {
  const kept = await vectors.marks();
  const missing = await index.look((look) => Object.entries(look.weeks()).filter(([week, mark]) => !isAlike(mark, kept[week])).map(([week]) => ({ week, places: look.places({ about: [], ...weekFrom(week) }) })));
  if (typeof missing === 'string') return undefined;
  const loose: number[] = [];
  for (const { week, places } of missing) {
    const had = new Set(await vectors.placesOf(week));
    // A week may hold more places than a call takes arguments.
    for (const place of places) if (!had.has(place)) loose.push(place);
  }
  loose.sort((a, b) => b - a);
  const last = await vectors.countedAfter(-1);
  const waitsBelow = async (place: number) => {
    const waits = await vectors.waitsBefore(place, before);
    const other = await index.look((look) => ({ place: loose.find((one) => one < place && look.timesOf(one).came < before) }));
    return Math.max(waits ?? -1, typeof other === 'string' ? -1 : other.place ?? -1);
  };
  if (!last) return loose.length || await vectors.waitsBefore(Infinity, now) !== undefined ? { none: true } : undefined;
  const latest = await waitsBelow(Infinity);
  if (latest < 0) return undefined;
  const [later, older] = latest > last.last ? [latest, await waitsBelow(last.last)] : [-1, latest];
  const next = older < 0 ? undefined : await vectors.countedAfter(older);
  const said = await index.look((look) => {
    const at = (place: number) => look.isListed(place) ? look.timesOf(place).at : dawnOf(place);
    return { upTo: later < 0 ? undefined : at(last.last), from: next && at(next.first) };
  });
  if (typeof said === 'string') return undefined;
  return { ...said.upTo === undefined ? {} : { upTo: said.upTo }, ...said.from === undefined ? {} : { from: said.from } };
}
