import type { Clock } from '../../../../src/both/time/ports/clock.ts';

type Wait = { due: number; run: () => void };

/** The time that passes is one for all. What each clock says is its own, and may be set anywhere. */
export function movedTime() {
  let passed = 0;
  const waits = new Set<Wait>();
  return {
    clock: (start: string): Clock & { set(to: string): void } => {
      let ahead = Date.parse(start) - passed;
      return {
        now: () => new Date(passed + ahead).toISOString(),
        set: (to) => { ahead = Date.parse(to) - passed; },
        later: (ms, run) => {
          const wait = { due: passed + ms, run };
          waits.add(wait);
          return () => { waits.delete(wait); };
        },
      };
    },
    /** Every computer sleeps so long. Its clock goes on, and what came due meanwhile comes once it is awake, as on a Mac. */
    skip: (ms: number) => { passed += ms; },
    /** Each wait comes due at its own time, and `rest` lets what it started end before the next. */
    pass: async (ms: number, rest: () => Promise<void> = async () => {}) => {
      const until = passed + ms;
      for (;;) {
        const [next] = [...waits].filter(({ due }) => due <= until).toSorted((a, b) => a.due - b.due);
        if (!next) break;
        waits.delete(next);
        passed = Math.max(passed, next.due);
        next.run();
        await rest();
      }
      passed = until;
    },
  };
}
