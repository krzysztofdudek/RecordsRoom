import type { DiskRoom } from '../../../both/room/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { countedOf, isAlike, sumOf, weekFrom, weekOf } from '../domain/meaning.ts';
import type { Index } from '../ports/index.ts';
import type { Placed, Vectors, Waits } from '../ports/vectors.ts';

/** In one step, so that it stays well under a second. */
const PLACES = 512;
/** So many texts are counted at once, and so many letters: one long message takes a small server half a minute. Another computer has a graphics card, and each call to it goes over the network. */
const AT_ONCE = { here: { texts: 4, letters: 3000 }, elsewhere: { texts: 16, letters: 20_000 } };
/** With so many waiting the counting is far behind. */
const MANY = 2000;
/** So much stays free above the floor, so that counting never takes the last room from what comes in. */
const SPARE = 1_000_000_000;

/** What is to be counted next. `free`: so many bytes may still be taken, and `isFarBehind`: very many texts wait. */
export type ToCount = { area: string; texts: { sum: string; text: string }[]; free: number; isFarBehind: boolean };
type Of = { index: Index; vectors: Vectors };

/**
 * Holds what is kept for the search by meaning against the index, a step at a time, and says which texts are to be counted. What
 * the index no longer lists loses its numbers, also while the search by meaning is switched off.
 */
export function counting({ of, clock, room, floor }: { of(area: string): Of; clock: Clock; room: DiskRoom; floor(): Promise<number> }) {
  /** Brings the latest week that differs one step on. */
  const compared = async ({ index, vectors }: Of) => {
    const listed = await index.look((look) => look.weeks());
    // Without an index nobody knows what went.
    if (typeof listed === 'string') return undefined;
    const kept = await vectors.marks();
    const week = Object.keys({ ...listed, ...kept }).toSorted().findLast((one) => !isAlike(listed[one], kept[one]));
    if (week === undefined) return vectors.anew();
    const before = await vectors.placesOf(week);
    const changes = await index.look((look) => {
      const now = look.places({ about: [], ...weekFrom(week) });
      const [had, has] = [new Set(before), new Set(now)];
      const fresh = now.filter((place) => !had.has(place)).slice(-PLACES).map((place): Placed => ({ place, sums: countedOf(look.worded(place)).map(sumOf) }));
      return { gone: before.filter((place) => !has.has(place)).slice(0, PLACES), fresh };
    });
    return typeof changes === 'string' ? undefined : await vectors.put(week, changes.gone, changes.fresh, clock.now()) ?? 'more';
  };

  /** The texts themselves stand in the index alone. */
  const textsOf = async ({ index, vectors }: Of, waits: Waits[], most: number) => {
    const found = await index.look((look) => waits.map((one) => ({ ...one, text: look.isListed(one.place) ? countedOf(look.worded(one.place))[one.part] : undefined })));
    if (typeof found === 'string') return [];
    const isRight = ({ sum, text }: typeof found[number]) => text !== undefined && sumOf(text) === sum;
    // It was read otherwise meanwhile, so it is compared once more.
    for (const { place } of found.filter((one) => !isRight(one))) await vectors.put(weekOf(place), [place], [], clock.now());
    let letters = 0;
    return found.filter(isRight).flatMap(({ sum, text = '' }, n) => n && (letters += text.length) > most ? [] : [{ sum, text }]);
  };

  return {
    next: async (areas: string[], where: keyof typeof AT_ONCE = 'here'): Promise<'more' | 'full' | ToCount | undefined> => {
      let full = false;
      const all = [];
      for (const area of areas) {
        const its = of(area);
        try {
          await its.vectors.mend();
          const said = await compared(its);
          if (said === 'more') return said;
          full ||= said === 'full';
          const waits = await its.vectors.waiting(MANY);
          if (waits.length) all.push({ area, waits });
        } catch {
          // Whatever it is, the counting of this area stops here and the writer goes on. The state says that this search does not answer.
        }
      }
      const [first] = all.toSorted((a, b) => b.waits[0]!.place - a.waits[0]!.place);
      if (!first) return full ? 'full' : undefined;
      const free = await room.free() - await floor();
      if (full || free < SPARE) return 'full';
      const texts = await textsOf(of(first.area), first.waits.slice(0, AT_ONCE[where].texts), AT_ONCE[where].letters);
      const isFarBehind = all.reduce((sum, { waits }) => sum + waits.length, 0) >= MANY;
      return texts.length ? { area: first.area, texts, free, isFarBehind } : 'more';
    },
    keep: async (area: string, rows: { sum: string; numbers?: Float32Array }[]) => of(area).vectors.keep(rows),
  };
}
