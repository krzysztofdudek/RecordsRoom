import type { Clock } from '../../../../src/both/time/ports/clock.ts';
export const movedClock = (at: { now: string }): Clock => ({ now: () => at.now });
