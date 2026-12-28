import type { Places } from '../../../../src/store/records/ports/places.ts';
import { writing, type Disk } from './records.ts';

const nothing = (): Disk['places'] => ({ of: new Map(), upTo: new Map() });

export function placesOn(disk: Disk): Places {
  let isHeld = false;
  let waiting = nothing();
  const standsOf = (sum: string) => {
    const [there, more] = [disk.places.of.get(sum) ?? [], waiting.of.get(sum)];
    return more ? [...there, ...more] : there;
  };
  const upToOf = (area: string) => Math.max(disk.places.upTo.get(area) ?? 0, waiting.upTo.get(area) ?? 0);
  return {
    hold: async () => { isHeld = true; },
    settle: async () => {
      isHeld = false;
      if (waiting.upTo.size) writing(disk, 'places');
      for (const [sum] of waiting.of) disk.places.of.set(sum, standsOf(sum));
      for (const [area] of waiting.upTo) disk.places.upTo.set(area, upToOf(area));
      waiting = nothing();
    },
    of: async (sum) => standsOf(sum).toSorted((a, b) => a.number - b.number).map(({ area, computer }) => ({ area, computer })),
    add: async (area, places, folder = area) => {
      if (!isHeld) writing(disk, 'places');
      const into = isHeld ? waiting : disk.places;
      for (const { sum, computer, number } of places) {
        if (!standsOf(sum).some((one) => one.area === area)) into.of.set(sum, [...into.of.get(sum) ?? [], { area, computer, number }]);
        into.upTo.set(folder, Math.max(into.upTo.get(folder) ?? 0, number));
      }
    },
    upTo: async (area) => upToOf(area),
  };
}
