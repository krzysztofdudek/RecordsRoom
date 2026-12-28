/** What proves that it is the person. So far that is the passphrase. */
export type Proof = {
  /** Since when this one holds, and whether another one held before. Nothing before the first day. */
  chosen(): Promise<{ at: string; isAnew: boolean } | undefined>;
  /** From now on this one proves it, and no other. It is on the disk when this returns. */
  choose(shown: string): Promise<void>;
  /** After five wrong ones a computer waits, and nothing more is looked at from there until the time that comes back. */
  of(computer: string, shown: string): Promise<'yes' | 'no' | { until: string }>;
};
