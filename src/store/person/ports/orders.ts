/** `key` is the public half. */
export type Key = { name: string; key: string; takenBack?: string };
/** What the person ordered, so far which computer has which key. When a call returns, it is on the disk. */
export type Orders = {
  keys(): Promise<Key[]>;
  /** A key that is there already goes by this name from now on, for somebody may have named its computer anew. */
  give(name: string, key: string): Promise<void>;
  /** Crosses out every key of this computer. None of them counts again, also when it is given once more. */
  takeBack(name: string, at: string): Promise<void>;
};
