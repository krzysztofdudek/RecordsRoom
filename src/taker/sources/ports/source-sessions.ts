/** `path` names it for `read` alone. `stamp` is another one as soon as anything about the file changed. `changed` is when, by its disk's clock, and decides nothing. */
export type SessionFile = { path: string; conversation: string; place: string; size: number; stamp: string; changed: string };
/** The conversations that an agent's program keeps on this computer. They are read, and nothing of them is held open or locked. */
export type SourceSessions = {
  /**
   * Every file there is, a conversation before those of the agents that it sent out. `shut` are the paths of the files and
   * folders that may not be opened, so what is in them may be there all the same. `missing`: there is no folder at all in
   * which the program would keep them.
   */
  files(): Promise<{ files: SessionFile[]; shut: string[]; missing: boolean }>;
  /** So many bytes at most from there on, fewer only at the end of the file. `gone`: nobody can read it now. The bytes hold until the next call. */
  read(path: string, from: number, most: number): Promise<Uint8Array | 'gone'>;
  /** After how many days without a change the program deletes a conversation. */
  keeps(): Promise<number>;
};
