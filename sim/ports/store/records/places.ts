import type { Places } from '../../../../src/store/records/ports/places.ts';
import { writing, type Disk } from './records.ts';

export function placesOn(disk: Disk): Places {
  return {
    of: async (sum) => structuredClone(disk.places.of.get(sum)),
    add: async (area, places) => {
      writing(disk, 'places');
      for (const { sum, computer, number } of places) {
        if (!disk.places.of.has(sum)) disk.places.of.set(sum, { area, computer });
        disk.places.upTo.set(area, Math.max(disk.places.upTo.get(area) ?? 0, number));
      }
    },
    upTo: async (area) => disk.places.upTo.get(area) ?? 0,
  };
}
