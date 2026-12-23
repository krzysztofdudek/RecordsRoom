import type { Key, Orders } from '../../../../src/store/person/ports/orders.ts';

export function ordersOn(disk: { keys: Key[] }): Orders {
  return {
    keys: async () => structuredClone(disk.keys),
    give: async (name, key) => { if (!disk.keys.some((one) => one.key === key)) disk.keys.push({ name, key }); },
    takeBack: async (name, at) => { for (const one of disk.keys) if (one.name === name) one.takenBack ??= at; },
  };
}
