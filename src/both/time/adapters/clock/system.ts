import type { Clock } from '../../ports/clock.ts';
export const systemClock: Clock = {
  now: () => new Date().toISOString(),
  later: (ms, run) => { const timer = setTimeout(run, ms); return () => clearTimeout(timer); },
};
