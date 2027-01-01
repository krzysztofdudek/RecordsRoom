/** One attachment of a folder of the archive, and the width and height that its smaller form has to have. */
export type Job = { area: string; sum: string; width: number; height: number };
/** `made`: the new file lies beside the original, on the disk and read back. `not`: the original stays. `silent`: the program ended without a word. */
export type Said = 'busy' | 'made' | 'not' | 'silent';
/**
 * The program that makes one picture smaller, one at a time. Without a job it shows that it works, on an invented picture that
 * is nowhere on the disk.
 */
export type Smaller = {
  /** False when there is not enough memory or one is under way, and then nothing began. */
  start(job?: Job): boolean;
  /** What became of the one that was started last. */
  ask(): Said;
  /** It is ended, and what it made goes. */
  drop(): void;
};
