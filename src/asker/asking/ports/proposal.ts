/** The file in which an agent says to which areas the things of an older archive belong. */
export type Proposal = {
  /** `missing`: nothing can be read there. `too long`: it has more than a mebibyte. */
  read(path: string): Promise<{ text: string } | 'missing' | 'too long'>;
};
export const LONGEST_PROPOSAL = 1024 * 1024;
