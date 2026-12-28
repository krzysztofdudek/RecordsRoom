import type { Places } from '../../../../src/store/records/ports/places.ts';
import { writing, type Disk } from './records.ts';

export function placesOn(disk: Disk): Places {
  return {
    of: async (sum) => (disk.places.of.get(sum) ?? []).toSorted((a, b) => a.number - b.number).map(({ area, computer }) => ({ area, computer })),
    add: async (area, places) => {
      writing(disk, 'places');
      for (const { sum, computer, number } of places) {
        const all = disk.places.of.get(sum) ?? [];
        if (!all.some((one) => one.area === area)) disk.places.of.set(sum, [...all, { area, computer, number }]);
        disk.places.upTo.set(area, Math.max(disk.places.upTo.get(area) ?? 0, number));
      }
    },
    upTo: async (area) => disk.places.upTo.get(area) ?? 0,
  };
}
