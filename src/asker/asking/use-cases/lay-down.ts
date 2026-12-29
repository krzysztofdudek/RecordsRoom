import { createHash } from 'node:crypto';
import type { Laid } from '../../../both/answers/offers.ts';
import { fieldsOf } from '../../../both/json.ts';
import type { Answer } from '../../../both/line/offers.ts';
import type { NewFile } from '../ports/new-file.ts';

type Part = { key: string; size: number; sum: string; bytes: Uint8Array };
function partIn(said: Answer): Part | undefined {
  const { key, size, sum, bytes } = fieldsOf(said);
  return typeof key === 'string' && typeof size === 'number' && typeof sum === 'string' && typeof bytes === 'string' ? { key, size, sum, bytes: Buffer.from(bytes, 'base64') } : undefined;
}

/** Fetches what this key opens in parts, and writes all of it into a new file. An answer without a part is given back as it is. */
export async function layDown({ ask, file }: { ask(question: object): Promise<Answer>; file: NewFile }, key: string, path: string): Promise<Laid | { answer: Answer }> {
  // Before anything is made here, for the archive may have nothing to give.
  const answer = await ask({ read: key, bytes: 0 });
  const first = partIn(answer);
  if (!first) return { answer };
  const { sum, size } = first;
  const made = await file.make(path);
  if (typeof made === 'string') return { laid: made, path };
  const all = createHash('sha256');
  let how: 'whole' | 'full' | 'broken' = 'broken';
  try {
    let at = 0;
    for (let part: Part | undefined = first; part?.sum === sum; part = partIn(await ask({ read: key, bytes: at }))) {
      if (!await made.put(part.bytes)) {
        how = 'full';
        break;
      }
      all.update(part.bytes);
      at += part.bytes.length;
      if (at >= size || !part.bytes.length) break;
    }
    if (how !== 'full' && at === size && all.digest('hex') === sum) how = 'whole';
  } finally {
    await made.end(how === 'whole');
  }
  return how === 'whole' ? { laid: how, path, key: first.key, size } : { laid: how, path };
}
