/** Front Desk, by its command on this computer. */
export type SourceFrontDesk = {
  /** What it prints for `answers --since`, which nobody has vouched for. `missing`: the computer has no such command. `silent`: it gave no answers, for its desk is away, does not give them to this computer, or it took more than a minute. */
  answers(since: string): Promise<unknown>;
};
