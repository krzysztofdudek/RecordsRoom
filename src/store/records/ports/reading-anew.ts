import type { Read } from '../domain/piece.ts';

/**
 * What an older archive handed over, read from the files alone: neither the register nor any note is asked. The writer may go
 * on beside it. It gives the words of every area without a leave, so nothing that answers an agent may have it.
 */
export type ReadingAnew = {
  /** The areas, by their signs, into which an older archive brought something. */
  areas(): Promise<string[]>;
  /** The files of its records there. `isApart`: of what is kept apart. */
  files(area: string, isApart: boolean): Promise<string[]>;
  /** The next pieces of a file behind this number, none when there are no more. Of a file that is gone there are none. */
  after(area: string, isApart: boolean, file: string, number: number): Promise<Read | 'damaged'>;
  /** The bytes that lie under this checksum, counted and summed up anew. */
  attached(area: string, isApart: boolean, sum: string): Promise<{ size: number; sum: string } | undefined>;
  /** The words that lie under this checksum: a field that was too long for its thing. */
  words(area: string, isApart: boolean, sum: string): Promise<string | undefined>;
};
