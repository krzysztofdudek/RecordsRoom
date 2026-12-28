import type { Caller } from '../../../../src/asker/asking/ports/caller.ts';

/** `who`: as the real one tells it, of whoever types now. */
export const callerWith = (who: Awaited<ReturnType<Caller['who']>>): Caller => ({ who: async () => JSON.parse(JSON.stringify(who)) as typeof who });
