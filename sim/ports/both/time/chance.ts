import { createHash } from 'node:crypto';
import type { Chance } from '../../../../src/both/time/ports/chance.ts';
/** The same seed gives the same bytes in the same order, so that a journal can be played back. */
export function seededChance(seed: string): Chance {
  let asked = 0;
  return {
    bytes: (count) => {
      const out = new Uint8Array(count);
      for (let at = 0; at < count; at += 32) out.set(createHash('sha256').update(`${seed} ${asked++}`).digest().subarray(0, count - at), at);
      return out;
    },
  };
}
