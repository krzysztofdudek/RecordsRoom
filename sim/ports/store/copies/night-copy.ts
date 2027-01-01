import { createHash } from 'node:crypto';
import type { Failure, Kept, Lost } from '../../../../src/store/copies/domain/night.ts';
import type { NightCopy } from '../../../../src/store/copies/ports/night-copy.ts';
import { isOlder } from '../../../../src/store/records/domain/apart.ts';
import { countsOf } from '../../../../src/store/records/domain/count.ts';
import type { Week } from '../search/vectors.ts';
import { nameOf, writing, type Disk, type Part, type Snapshot } from '../records/records.ts';

const sumOf = (text: string) => createHash('sha256').update(text).digest('hex');
const sumOfWeek = ({ places, texts }: Week) => sumOf(JSON.stringify([...places, ...texts]));
const DEEP = /\/apart$/;
/** By the area, or by the name of a file in it. What an older archive handed over is in no copy, as on a real disk. */
const isCopied = (name: string) => !isOlder(name.split(' ')[0]!);

/** `before` each write of a copy, a disk that is full says so. */
export function copiesOn(disk: Disk): NightCopy {
  const copies = disk.copies ??= {};
  let left: (() => (Kept | Lost)[])[] | undefined;
  let [planned, done] = [0, 0];
  /** Each file counts as one byte. */
  const toCopy = () => [...disk.areas].flatMap(([area, parts]) => isCopied(area) ? parts : []).filter((part) => !(part.packed && copies.last?.night.files.some(({ path }) => path.endsWith(`/${nameOf(part)}.sqlite`)))).length + [...disk.vectors ?? []].flatMap(([area, weeks]) => isCopied(area) ? [...weeks].filter(([week, one]) => !one.damaged && copies.last?.night.files.find(({ path }) => path === `areas/${area}/vectors/${week}.sqlite`)?.sum !== sumOfWeek(one)) : []).length + [...disk.files.keys()].filter((name) => isCopied(name) && !copies.last?.disk.files.has(name)).length + [...disk.smaller?.keys() ?? []].filter((name) => isCopied(name) && !copies.last?.disk.smaller?.has(name)).length;
  const orFailure = <T>(work: () => T): T | Failure => {
    if (copies.away) return 'away';
    try {
      writing(disk, 'copy');
    } catch {
      return 'full';
    }
    return work();
  };
  const ofRecords = (into: Snapshot, area: string, part: Part): (Kept | Lost)[] => {
    const path = `areas/${area}/records/${nameOf(part)}.sqlite`;
    const put = (one: Part) => { into.disk.areas.set(area, [...into.disk.areas.get(area) ?? [], one]); };
    if (part.damaged === 'whole' || part.damaged === 'shut' || part.damaged === 'a line' && part.packed) {
      const known = copies.last?.night.files.find((one) => one.path === path);
      const its = copies.last?.disk.areas.get(area)?.find((one) => nameOf(one) === nameOf(part));
      if (!known || !its) return [{ path, lost: true, records: { area, file: nameOf(part) } }];
      put(its);
      return [{ ...known, older: true }];
    }
    // No piece changes once it is there, only the list of them does.
    const pieces = part.pieces.slice(0, part.damaged === 'a line' ? -1 : undefined);
    put({ week: part.week, part: part.part, packed: part.packed, pieces });
    return [{ path, sum: sumOf(JSON.stringify(pieces.map(({ number }) => number))), size: pieces.length, ...part.packed ? { once: true as const } : {}, records: { area, file: nameOf(part) }, counts: countsOf(area, pieces), ...part.damaged === 'a line' ? { unread: 1 } : {} }];
  };
  const ofVectors = (into: Snapshot, area: string, week: string, one: Week): (Kept | Lost)[] => {
    const path = `areas/${area}/vectors/${week}.sqlite`;
    const known = copies.last?.night.files.find((one) => one.path === path);
    const its = one.damaged ? known && copies.last?.disk.vectors?.get(area)?.get(week) : one;
    if (!its) return [{ path, lost: true }];
    const vectors = into.disk.vectors ??= new Map<string, Map<string, Week>>();
    vectors.set(area, new Map([...vectors.get(area) ?? [], [week, structuredClone(its)]]));
    return [one.damaged ? { ...known!, older: true } : { path, sum: sumOfWeek(one), size: one.places.size }];
  };
  return {
    stands: async () => copies.away ? undefined : copies.last?.night.at,
    last: async () => copies.last?.night,
    other: async () => copies.other?.night.files.length ? copies.other.night : undefined,
    needs: async () => copies.away ? 'away' : left ? Math.max(0, planned - done) : toCopy(),
    drop: async () => {
      left = undefined;
      if (!copies.away) copies.other = undefined;
    },
    begin: async () => {
      copies.other = undefined;
      [planned, done] = [toCopy(), 0];
      return orFailure(() => {
        const { noted, seal, computers } = disk;
        const into: Snapshot = copies.other = { night: { at: '', files: [] }, disk: { noted, seal, ...copies.life === undefined ? {} : { life: copies.life }, computers: structuredClone(computers), areas: new Map(), files: new Map(), smaller: new Map(), taken: new Map(disk.taken) } };
        const areas = () => [...new Set([...disk.areas.keys(), ...[...disk.files.keys(), ...disk.smaller?.keys() ?? []].map((name) => name.split(' ')[0]!)])].filter(isCopied).toSorted();
        const ofArea = (area: string) => [
          ...[...disk.vectors?.get(area) ?? []].map(([week, one]) => () => ofVectors(into, area, week, one)),
          ...(disk.areas.get(area) ?? []).map((part) => () => ofRecords(into, area, part)),
          () => [...disk.smaller ?? []].flatMap(([name, one]) => {
            const [its, sum = ''] = name.split(' ');
            if (its !== area) return [];
            into.disk.smaller!.set(name, one);
            return [{ path: `areas/${area}/files/${sum}.${one.sum}.webp`, sum: one.sum, size: one.bytes.length, once: true as const, counts: [{ area, things: 1 }] }];
          }),
          () => [...disk.files].flatMap(([name, file]) => {
            const [its, sum = ''] = name.split(' ');
            if (its !== area || !file.whole) return [];
            into.disk.files.set(name, file);
            return [{ path: `areas/${area}/files/${sum}`, sum, size: file.bytes.length, once: true as const, counts: [{ area, things: 1 }] }];
          }),
        ];
        left = [...areas().filter((area) => !DEEP.test(area)).flatMap(ofArea), () => {
          left?.push(...areas().filter((area) => DEEP.test(area)).flatMap(ofArea));
          return [];
        }];
        return [{ path: 'state.sqlite', sum: sumOf(`${noted}`), size: 1 }];
      });
    },
    more: async () => orFailure(() => {
      const files = left?.shift()?.();
      done += files?.length ?? 0;
      return files ?? 'done';
    }),
    end: async (night) => orFailure(() => {
      const made = { ...night, files: [...night.files, { path: 'orders.sqlite', sum: sumOf(JSON.stringify(disk.keys)), size: 1 }] };
      const { keys, passphrase, rights } = structuredClone({ keys: disk.keys, passphrase: disk.passphrase, rights: disk.rights });
      copies.other!.night = made;
      Object.assign(copies.other!.disk, { keys, passphrase, rights });
      return made;
    }),
    take: async () => orFailure(() => {
      if (!copies.other?.night.files.length) return 'failed';
      copies.last = copies.other;
      left = undefined;
      copies.other = undefined;
      return undefined;
    }),
    noted: async () => {
      const { tried, held, back, life, begun } = copies;
      // What was noted is replaced as a whole, and never changed.
      return { ...tried ? { tried } : {}, ...held ? { held } : {}, ...back ? { back } : {}, ...life ? { life } : {}, ...begun ? { begun } : {} };
    },
    note: async (what) => { Object.assign(copies, structuredClone(what)); },
  };
}
