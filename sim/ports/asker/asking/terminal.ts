import type { Terminal } from '../../../../src/asker/asking/ports/terminal.ts';

/** Somebody who types these lines and then leaves, or nobody at all. `shown` is all that stands in the window. */
export function terminalWith(typed: string[] | undefined, shown: string[]): Terminal {
  const left = [...typed ?? []];
  return {
    isThere: () => typed !== undefined,
    shows: (lines) => { shown.push(...lines); },
    asksHidden: async (prompt) => {
      shown.push(prompt);
      return left.shift();
    },
  };
}
