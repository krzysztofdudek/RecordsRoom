import type { Cards } from '../../areas/offers.ts';
import type { Log } from '../../faults/offers.ts';
import { ENDED, linesOf, saidFrom } from './lines.ts';

/**
 * The store's end of the line to one start of a helper: who waits, and what its bytes mean. `broken` is called for
 * anything a helper may not say, and whoever holds the helper ends it. `hear` is there for the writer alone, and `log` is the store's own.
 */
export function talk(hear: ((said: Cards) => void) | undefined, broken: () => void, log: Log) {
  const waiting = new Map<number, (answer: unknown) => void>();
  let deaf = false;
  const read = linesOf();
  const refuse = () => {
    deaf = true;
    broken();
  };
  return {
    /** Whoever asked the question of this number waits for the answer that carries it. */
    await: (n: number, done: (answer: unknown) => void) => { waiting.set(n, done); },
    take: (bytes: Uint8Array) => {
      if (deaf) return;
      const lines = read(bytes);
      if (!lines) return refuse();
      for (const text of lines) {
        const said = saidFrom(text);
        if (said && 'log' in said) log.say(said.log);
        else if (said && 'told' in said && hear) hear(said.told);
        else if (said && 'answer' in said && waiting.has(said.n)) {
          const done = waiting.get(said.n)!;
          waiting.delete(said.n);
          done(said.answer);
        } else return refuse();
      }
    },
    over: () => {
      deaf = true;
      const left = [...waiting.values()];
      waiting.clear();
      for (const done of left) done(ENDED);
    },
  };
}
