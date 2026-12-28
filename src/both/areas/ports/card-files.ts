import type { Cards } from '../domain/card.ts';
export type CardFiles = {
  read(): Promise<Cards>;
  /** A folder as it was written, as it is called behind each link on its way, and last where it really stands. Whether anything stands there makes no difference. */
  namesOf(folder: string): Promise<string[]>;
};
