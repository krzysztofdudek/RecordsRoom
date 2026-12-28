import { fieldsOf } from '../../../both/json.ts';
import type { Index } from '../ports/index.ts';

/** The entries of one thing by its names in the records, also those that no search finds. */
export async function open(index: Index, asked: unknown) {
  const { source, place, id } = fieldsOf(asked);
  if (typeof source !== 'string' || typeof place !== 'string' || typeof id !== 'string') return { refused: 'no such thing' as const };
  const entries = await index.look((look) => look.entries(source, place, id));
  return typeof entries === 'string' ? { looked: 'nobody' as const, reason: entries } : { entries };
}
