import type { Cards } from '../domain/card.ts';
export type CardFiles = {
  read(): Promise<Cards>;
  /** A folder as it was written, and as it is called where the links on its way lead. Whether anything stands there makes no difference. */
  namesOf(folder: string): Promise<string[]>;
};
