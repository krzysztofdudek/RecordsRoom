import { fieldsOf } from '../../../both/json.ts';
import type { Index } from '../ports/index.ts';
import { find } from './find.ts';
import { open } from './open.ts';

/** `open` names a thing. Everything else is looked for by its words. */
export async function answer(index: Index, question: unknown) {
  const { open: thing } = fieldsOf(question);
  return thing === undefined ? find(index, question) : open(index, thing);
}
