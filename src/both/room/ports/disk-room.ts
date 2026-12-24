/** The disk on which a folder of ours lies. */
export type DiskRoom = {
  /** The bytes that a program of this person may still take. */
  free(): Promise<number>;
};
