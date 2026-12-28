/** A file by its path below the folder, with `/` between the names. `changed` is when it was saved last. */
export type Listed = { path: string; size: number; changed: string };
/** The folders of the person, which are only read. */
export type SourceFolders = {
  /** All files below the folder, without those in hidden folders and in `node_modules`, and without links. Under Git only what Git does not leave out, unless `all`. A link on the way that leads out of the folder gives no file. Nothing when the folder cannot be opened, and `isPart` when something in it could not be. */
  list(folder: string, all: boolean): Promise<{ files: Listed[]; isPart?: true } | undefined>;
  /** The checksum of all bytes of a file, and the bytes of one that has no more than `most`. Nothing when it cannot be read. */
  read(folder: string, path: string, most: number): Promise<{ sum: string; bytes?: Uint8Array } | undefined>;
};
