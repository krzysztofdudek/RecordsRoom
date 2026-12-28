import type { Collection, Filed } from '../../../../src/taker/collections/domain/files.ts';
import type { CollectionList } from '../../../../src/taker/collections/ports/collection-list.ts';

/** What the taker's folder holds of its collections. */
export type ListThere = { all: Map<string, Collection>; files: Map<string, Map<string, { file: Filed; text?: string }>> };
export const newList = (): ListThere => ({ all: new Map(), files: new Map() });

export function collectionListOf(there: () => ListThere): CollectionList {
  const key = ({ id, area }: Pick<Collection, 'id' | 'area'>) => JSON.stringify([id, area]);
  const of = (one: Pick<Collection, 'id' | 'area'>) => {
    const found = there().files.get(key(one)) ?? new Map<string, { file: Filed; text?: string }>();
    there().files.set(key(one), found);
    return found;
  };
  return {
    all: async () => structuredClone([...there().all.values()]),
    save: async (one) => { there().all.set(key(one), structuredClone(one)); },
    files: async (one) => [...of(one)].toSorted(([a], [b]) => a < b ? -1 : 1).map(([, { file }]) => structuredClone(file)),
    note: async (one, file, text) => {
      const before = of(one).get(file.path)?.text;
      const held = text ?? before;
      of(one).set(file.path, { file: structuredClone(file), ...held === undefined ? {} : { text: held } });
    },
    text: async (one, path) => of(one).get(path)?.text,
    forget: async (one, path) => { of(one).delete(path); },
  };
}
