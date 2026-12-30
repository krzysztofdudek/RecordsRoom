import type { Right } from '../../../../src/both/areas/offers.ts';
import type { Areas, Means, There } from '../../../../src/both/line/offers.ts';
import type { Key, Orders } from '../../../../src/store/person/ports/orders.ts';

export function ordersOn(disk: { keys: Key[]; rights?: Right[]; whose?: Record<string, Areas>; means?: Means; there?: There }): Orders {
  return {
    keys: async () => disk.keys.map((one) => ({ ...one })),
    give: async (name, key) => {
      const known = disk.keys.find((one) => one.key === key);
      if (known) known.name = name;
      else disk.keys.push({ name, key });
    },
    takeBack: async (name, at) => { for (const one of disk.keys) if (one.name === name) one.takenBack ??= at; },
    rights: async () => disk.rights?.map((one) => ({ ...one })),
    keepRights: async (rights) => { disk.rights = structuredClone(rights); },
    areas: async () => structuredClone(disk.whose ?? {}),
    keepAreas: async (computer, areas) => { disk.whose = { ...disk.whose, [computer]: { ...disk.whose?.[computer], ...areas } }; },
    means: async () => structuredClone(disk.means ?? 'on'),
    keepMeans: async (means) => { disk.means = structuredClone(means); },
    there: async () => structuredClone(disk.there),
    keepThere: async (there) => { disk.there = structuredClone(there); },
  };
}
