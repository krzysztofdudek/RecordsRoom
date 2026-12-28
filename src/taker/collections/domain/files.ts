import { createHash } from 'node:crypto';
import { holdsKey, isCalledLikeKey } from '../../documents/offers.ts';

/** A longer file is kept by its name and checksum alone. */
export const LARGEST_FILE = 500 * 1024 * 1024;
/** A longer text would not fit a delivery, so such a file is not read. */
export const LONGEST_TEXT = 4 * 1024 * 1024;
/** More files or bytes than these go in only when the number of files is typed back. */
export const MOST_FILES = 5000;
export const MOST_BYTES = 2 * 1024 ** 3;

/** A collection, or the Workspace of an area, whose `id` is then `WORKSPACE`. */
export type Collection = { id: string; name: string; area: string; folder: string; by: string; at: string; isAll?: true; rests?: true; looked?: string; /** The person has not said yes to it yet. */ proposed?: true; /** The last look could not see all of it. */ isPart?: true };
export const WORKSPACE = 'workspace';
export const sourceOf = ({ id }: Pick<Collection, 'id'>) => id === WORKSPACE ? 'workspace' : 'collection';
export const placeOf = ({ id }: Pick<Collection, 'id'>) => id === WORKSPACE ? WORKSPACE : `collection/${id}`;

/** `changed` is when the file was saved, and `gone` when it was first missed. `sum` is of what was read, and `sent` of what is in the archive. */
export type Filed = { path: string; size: number; changed: string; sum: string; gone?: string; sent?: string };

export const sumOfText = (text: string) => createHash('sha256').update(text).digest('hex');
export const idFor = (name: string, at: string) => sumOfText(JSON.stringify([name, at])).slice(0, 16);

/** Hidden folders and hidden files stay out, and so does what a package manager lays down. */
export const staysOut = (path: string) => path.split('/').some((one) => one.startsWith('.') || one === 'node_modules');

/** The words of a file that is text, or nothing for any other. */
export function textIn(bytes: Uint8Array): string | undefined {
  if (bytes.includes(0)) return undefined;
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  // What is not text does not come back as the same bytes.
  return Buffer.from(text).equals(bytes) ? text : undefined;
}

/** `path` is the whole one, for the folder above it may be what holds keys. */
export const isKeys = (folder: string) => isCalledLikeKey(`${folder}/`);

/** What goes into the archive for a file, or nothing for one that holds a key. `sum` is that of all its bytes. */
export function keptOf(path: string, { bytes, sum }: { bytes?: Uint8Array; sum: string }): string | undefined {
  if (isCalledLikeKey(path)) return undefined;
  const text = bytes && bytes.length <= LONGEST_TEXT ? textIn(bytes) : undefined;
  if (text === undefined) return `[a file, not read · checksum ${sum}]`;
  return holdsKey(text, true) ? undefined : text;
}

export type Counted = { files: number; bytes: number; byText: number; byName: number; over: string[]; keys: string[] };
