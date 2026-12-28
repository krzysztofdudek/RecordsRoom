import { createHash } from 'node:crypto';

/** With the keys of each object in their order, so that two programs that hold the same write the same. */
function inOrder(one: unknown): unknown {
  if (Array.isArray(one)) return one.map(inOrder);
  return typeof one === 'object' && one !== null ? Object.fromEntries(Object.entries(one).toSorted(([a], [b]) => a < b ? -1 : 1).map(([key, held]) => [key, inOrder(held)])) : one;
}
/** Of these the version says only how many copies were offered before, and that may be another number the next time. */
const COUNTED = new Set<unknown>(['conversation', 'reason']);
/** The checksum of all that an older archive said of a thing and that no other field of the lists holds. It reckons the same, so not a sign of this may change on one side alone. */
export function restOf({ at: _, area: __, was: ___, words: ____, original: _____, files: ______, version, ...rest }: Record<string, unknown>) {
  return createHash('sha256').update(JSON.stringify(inOrder(COUNTED.has(rest.kind) ? rest : { ...rest, version }))).digest('hex');
}
