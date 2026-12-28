import type { Collection, Filed } from '../domain/files.ts';

/** What somebody put in, and what is known of each file there. */
export type CollectionList = {
  all(): Promise<Collection[]>;
  /** In the place of the one with the same id and area. */
  save(one: Collection): Promise<void>;
  files(one: Pick<Collection, 'id' | 'area'>): Promise<Filed[]>;
  /** In the place of what was known of this path. `text` is what of the file goes to the archive, and without it the one before stays. */
  note(one: Pick<Collection, 'id' | 'area'>, file: Filed, text?: string): Promise<void>;
  text(one: Pick<Collection, 'id' | 'area'>, path: string): Promise<string | undefined>;
  forget(one: Pick<Collection, 'id' | 'area'>, path: string): Promise<void>;
};
