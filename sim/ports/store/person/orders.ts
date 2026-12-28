import type { Key, Orders } from '../../../../src/store/person/ports/orders.ts';

export function ordersOn(disk: { keys: Key[] }): Orders {
  return {
    keys: async () => structuredClone(disk.keys),
    give: async (name, key) => {
      const known = disk.keys.find((one) => one.key === key);
      if (known) known.name = name;
      else disk.keys.push({ name, key });
    },
    takeBack: async (name, at) => { for (const one of disk.keys) if (one.name === name) one.takenBack ??= at; },
  };
}
