import type { Terminal } from '../../../../src/asker/asking/ports/terminal.ts';

/** Somebody who types these lines and then leaves, or nobody at all. In the place of a null they wait, and type what `later` gives. `shown` is all that stands in the window. */
export function terminalWith(typed: (string | null)[] | undefined, shown: string[], later?: () => Promise<string>): Terminal {
  const left = [...typed ?? []];
  return {
    isThere: () => typed !== undefined,
    shows: (lines) => { shown.push(...lines); },
    asksHidden: async (prompt) => {
      shown.push(prompt);
      const next = left.shift();
      return next === null ? later?.() : next;
    },
  };
}
