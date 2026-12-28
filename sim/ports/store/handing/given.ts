import { areaOf, signOf, type MayRead } from '../../../../src/both/areas/offers.ts';
import type { Given, Rest } from '../../../../src/store/handing/offers.ts';

/** By the sign of the area. */
export type GivenFile = Map<string, { given: Set<string>; rests: Map<string, Rest> }>;

/** `isFull`: this write finds no room. */
export function givenOn(files: GivenFile, isFull: () => boolean = () => false): Given {
  const of = (leave: MayRead) => files.get(signOf(areaOf(leave)));
  const line = (key: string, conversation: string) => JSON.stringify([key, conversation]);
  return {
    note: async (leave, _at, { to, keys, next }) => {
      if (isFull()) throw Object.assign(new Error('database or disk is full'), { errcode: 13 });
      const file = of(leave) ?? { given: new Set<string>(), rests: new Map<string, Rest>() };
      for (const conversation of to) for (const key of keys) file.given.add(line(key, conversation));
      if (next) file.rests.set(next.key, structuredClone(next.rest));
      files.set(signOf(areaOf(leave)), file);
    },
    goesOn: async (leave, key) => structuredClone(of(leave)?.rests.get(key)),
    has: async (leave, key, conversation) => of(leave)?.given.has(line(key, conversation)) ?? false,
  };
}
