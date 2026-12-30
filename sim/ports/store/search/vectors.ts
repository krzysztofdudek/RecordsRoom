import { bitsFrom, distances, likeness, packed, reachOf, REST, unpacked, type Mark } from '../../../../src/store/search/domain/meaning.ts';
import type { Vectors, Waits } from '../../../../src/store/search/ports/vectors.ts';
import { writing, type Disk } from '../records/records.ts';

/** `texts` by their checksums. The `row` is empty for one that the model cannot take, and none for one that waits. `places` have the checksums of their texts. */
export type Week = { places: Map<number, string[]>; texts: Map<string, { since: string; row?: string }>; remains?: true; damaged?: true; shut?: true };
const IN_FULL = 1000;

/** Those of an area. */
export function vectorsOn(disk: Disk, area: string): Vectors {
  const all = () => {
    const vectors = disk.vectors ??= new Map<string, Map<string, Week>>();
    const its = vectors.get(area) ?? new Map<string, Week>();
    vectors.set(area, its);
    return its;
  };
  const cameBack = new Set<string>();
  const latest = () => [...all()].toSorted(([a], [b]) => b.localeCompare(a)).map(([week, one]) => ({ week, ...one, has: one }));
  const sound = () => {
    if (latest().some(({ shut }) => shut)) throw new Error('unable to open database file');
    return latest().filter(({ damaged }) => !damaged);
  };
  const markOf = ({ places }: Week): Mark => ({ places: places.size, sum: [...places.keys()].reduce((so, one) => so + one % REST, 0) });
  const fits = (work: () => void) => {
    try {
      writing(disk, 'vectors');
    } catch {
      return 'full' as const;
    }
    work();
  };
  const isCounted = (one: Week, place: number) => one.places.get(place)!.some((sum) => one.texts.get(sum)?.row);
  return {
    mend: async () => {
      for (const { week, damaged } of latest()) if (damaged) {
        const copy = cameBack.has(week) ? undefined : disk.copies?.last?.disk.vectors?.get(area)?.get(week);
        cameBack.add(week);
        if (copy) all().set(week, structuredClone(copy));
        else all().delete(week);
      }
    },
    marks: async () => Object.fromEntries(sound().flatMap((one) => one.places.size ? [[one.week, markOf(one)]] : [])),
    placesOf: async (week) => sound().filter((one) => one.week === week).flatMap(({ places }) => [...places.keys()].toSorted((a, b) => a - b)),
    put: async (week, gone, fresh, now) => fits(() => {
      const its: Week = all().get(week) ?? { places: new Map(), texts: new Map() };
      all().set(week, its);
      const left = gone.flatMap((place) => {
        const sums = its.places.get(place) ?? [];
        its.places.delete(place);
        return sums;
      });
      for (const { place, sums } of fresh) {
        if (!its.places.has(place)) its.places.set(place, sums);
        for (const sum of sums) if (!its.texts.has(sum)) {
          const row = sound().map(({ texts }) => texts.get(sum)?.row).find((one) => one !== undefined);
          its.texts.set(sum, { since: now, ...row === undefined ? {} : { row } });
        }
      }
      const kept = new Set([...its.places.values()].flat());
      for (const sum of left) if (!kept.has(sum)) its.texts.delete(sum);
      if (left.length) its.remains = true;
    }),
    anew: async () => {
      const old = latest().filter(({ remains }) => remains);
      return old.length ? fits(() => {
        for (const { week, has } of old) {
          if (has.places.size) delete has.remains;
          else all().delete(week);
        }
      }) : undefined;
    },
    waiting: async (most) => {
      const waits = new Map<string, Waits>();
      for (const { places, texts } of sound()) {
        for (const [place, sums] of [...places].toSorted(([a], [b]) => b - a)) for (const [part, sum] of sums.entries()) if (texts.get(sum)!.row === undefined && !waits.has(sum)) waits.set(sum, { place, part, sum });
      }
      return [...waits.values()].slice(0, most);
    },
    waits: async () => sound().reduce((so, { texts }) => so + [...texts.values()].filter(({ row }) => row === undefined).length, 0),
    keep: async (rows) => fits(() => {
      for (const { texts } of sound()) for (const { sum, numbers } of rows) {
        const one = texts.get(sum);
        if (one && one.row === undefined) one.row = numbers ? packed(numbers) : '';
      }
    }),
    waitsBefore: async (place, since) => {
      const waits = sound().flatMap(({ places, texts }) => [...places].flatMap(([at, sums]) => at < place && sums.some((sum) => { const one = texts.get(sum)!; return one.row === undefined && one.since < since; }) ? [at] : []));
      return waits.length ? Math.max(...waits) : undefined;
    },
    countedAfter: async (place) => {
      const counted = sound().flatMap(({ has }) => [...has.places.keys()].filter((at) => at > place && isCounted(has, at)));
      return counted.length ? { first: Math.min(...counted), last: Math.max(...counted) } : undefined;
    },
    nearest: async (question, { first, last, among }, most) => {
      if (sound().length < all().size) return 'failed';
      const texts = new Map<string, { place: number; part: number; numbers: Float32Array }>();
      for (const { places, texts: its } of sound()) for (const [place, sums] of places) if (place >= first && place <= last && (!among || among.has(place))) for (const [part, sum] of sums.entries()) {
        const numbers = unpacked(its.get(sum)!.row);
        if (numbers && !(texts.get(sum)?.place! > place)) texts.set(sum, { place, part, numbers });
      }
      const [asked, found] = [bitsFrom(question), [...texts.values()]];
      const far = found.map(({ numbers }) => distances(asked, bitsFrom(numbers)));
      const reach = reachOf(far, IN_FULL);
      return found.filter((_, n) => reach < 0 || far[n]![0]! <= reach).map((one) => ({ ...one, like: likeness(question, one.numbers) })).toSorted((a, b) => b.like - a.like || b.place - a.place).slice(0, most).map(({ place, part }) => ({ place, part }));
    },
  };
}
