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
  };
}

/** What the start of the writer does first. Whether another archive stands there now. */
export function goBackOn(disk: Disk) {
  const { laid, last, away } = disk.copies ?? {};
  if (!laid?.noted) return false;
  const { noted, areas, files, seal, taken, computers } = laid.disk;
  const replaced = { areas: disk.areas, files: disk.files };
  Object.assign(disk, { noted, seal, computers: structuredClone(computers), taken: new Map(taken), files: new Map(files), registers: new Map(), places: { of: new Map(), upTo: new Map() } });
  disk.areas = new Map([...areas].map(([area, parts]) => [area, parts.map((part) => ({ ...part, pieces: [...part.pieces] }))]));
  disk.copies = { ...last ? { last } : {}, ...away ? { away } : {}, ...laid.noted, replaced };
  return true;
}
