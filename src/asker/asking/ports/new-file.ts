/** A file that somebody wants written here. Nothing that is there already is changed. */
export type NewFile = {
  /** Makes it, for this account alone. `there`: something stands at that place. `no folder`: no file can be made there. */
  make(path: string): Promise<'there' | 'no folder' | {
    /** Puts these bytes behind those before. False when the disk is full. */
    put(bytes: Uint8Array): Promise<boolean>;
    /** Without `isWhole` it goes again. */
    end(isWhole: boolean): Promise<void>;
  }>;
};
