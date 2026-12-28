import type { OwnTaker, Whose } from '../../../../src/asker/asking/ports/own-taker.ts';

/** `whoseIs` is that of a taker that runs, or nothing when none does. */
export const takerWith = (whoseIs: () => ((names: string[]) => Promise<Whose>) | undefined): OwnTaker => ({
  whoseIs: async (names) => {
    const asked = whoseIs();
    return asked ? JSON.parse(JSON.stringify(await asked(names))) as Whose : 'away';
  },
});
