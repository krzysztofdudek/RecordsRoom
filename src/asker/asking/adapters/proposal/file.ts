import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { LONGEST_PROPOSAL, type Proposal } from '../../ports/proposal.ts';

const NOTHING_THERE = ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP', 'ENAMETOOLONG'];

export const proposalHere = (): Proposal => ({
  read: async (path) => {
    let file: number;
    try {
      // Without waiting, for a pipe that nobody writes into would hold it for ever.
      file = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
    } catch (error) {
      if (!NOTHING_THERE.includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      return 'missing';
    }
    try {
      const its = fstatSync(file);
      if (!its.isFile()) return 'missing';
      return its.size > LONGEST_PROPOSAL ? 'too long' : { text: readFileSync(file, 'utf8') };
    } finally {
      closeSync(file);
    }
  },
});
