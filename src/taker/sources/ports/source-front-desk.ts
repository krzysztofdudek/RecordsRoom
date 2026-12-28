/** Front Desk, by its command on this computer. */
export type SourceFrontDesk = {
  /** What it prints for `answers --since`, which nobody has vouched for. `missing`: the computer has no such command. `refused`: the desk does not give them to this computer. `silent`: it gave no answers for another reason, such as a desk that is away. */
  answers(since: string): Promise<unknown>;
};
