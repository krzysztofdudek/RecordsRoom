import { LONGEST_PROPOSAL, type Proposal } from '../../../../src/asker/asking/ports/proposal.ts';

/** These files, by their paths. */
export const proposalOn = (files: Record<string, string>): Proposal => ({
  read: async (path) => {
    const text = files[path];
    return text === undefined ? 'missing' : Buffer.byteLength(text) > LONGEST_PROPOSAL ? 'too long' : { text };
  },
});
