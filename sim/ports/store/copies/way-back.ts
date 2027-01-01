import type { Failure } from '../../../../src/store/copies/domain/night.ts';
import type { WayBack } from '../../../../src/store/copies/ports/way-back.ts';
import { writing, type Disk } from '../records/records.ts';

export function wayBackOn(disk: Disk): WayBack {
  const copies = disk.copies ??= {};
  let steps = 0;
  const orFailure = <T>(work: () => T): T | Failure => {
    if (copies.away) return 'away';
    try {
      writing(disk, 'copy');
    } catch {
      return 'full';
    }
    return work();
  };
  const drop = () => { copies.laid = copies.replaced = undefined; };
  return {
    begin: async ({ at, files }) => {
      drop();
      return orFailure(() => {
        if (copies.last?.night.at !== at) return 'failed';
        copies.laid = { disk: copies.last.disk };
        steps = files.length;
        return undefined;
      });
    },
    more: async () => orFailure(() => {
      if (copies.last?.damaged) return 'damaged';
      return --steps > 0 ? 'more' : 'done';
    }),
    ready: async (noted) => orFailure(() => {
      copies.laid!.noted = structuredClone(noted);
      return undefined;
    }),
    drop: async () => drop(),
    broken: async () => {
      const files = [...disk.areas.values()].some((parts) => parts.length) ? disk.broken ?? [] : [];
      if (!files.length) return undefined;
      disk.held = true;
      const { last, away } = copies;
      return { files: structuredClone(files), ...last && !last.damaged && !away ? { night: structuredClone(last.night) } : {} };
    },
    mend: async (files, { at }, noted) => orFailure(() => {
      if (copies.last?.night.at !== at || copies.last.damaged) return 'failed';
      const { noted: upTo, seal, taken, computers, life, keys = [], passphrase, rights } = structuredClone(copies.last.disk);
      if (files.includes('state')) {
        Object.assign(disk, { noted: upTo, seal, taken: taken ?? new Map(), computers });
        copies.tried = copies.held = copies.back = undefined;
        copies.life = life;
      }
      if (files.includes('orders')) Object.assign(disk, { keys, passphrase, rights, wrong: new Map() });
      disk.broken = disk.broken?.filter((one) => !files.includes(one));
      Object.assign(copies, structuredClone(noted));
      return undefined;
    }),
  };
}

/** What the start of the writer does first. Whether another archive stands there now. */
export function goBackOn(disk: Disk) {
  const { laid, last, away } = disk.copies ?? {};
  if (!laid?.noted) return false;
  const { noted, areas, files, smaller, seal, taken, computers, vectors } = laid.disk;
  const replaced = { areas: disk.areas, files: disk.files };
  Object.assign(disk, { noted, seal, computers: structuredClone(computers), taken: new Map(taken), files: new Map(files), smaller: new Map(smaller), tried: new Set(), vectors: structuredClone(vectors ?? new Map()), registers: new Map(), places: { of: new Map(), upTo: new Map() } });
  disk.areas = new Map([...areas].map(([area, parts]) => [area, parts.map((part) => ({ ...part, pieces: [...part.pieces] }))]));
  disk.copies = { ...last ? { last } : {}, ...away ? { away } : {}, ...laid.noted, replaced };
  return true;
}
