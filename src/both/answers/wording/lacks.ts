import type { Lacks } from '../domain/answer.ts';
import { counted } from './times.ts';

/** Stands where something is missing, between the words that are there. */
export function lacksLine({ how, letters, named }: Lacks) {
  if (how === 'middle') return `[T3 cut ${counted(letters)} characters out of the middle]`;
  return `[T3 kept the ${how} ${counted(letters)} characters, and ${named ? 'the file with the rest was gone' : 'names no file with the rest'}]`;
}
const KINDS: Record<string, string> = { picture: 'a picture', film: 'a film or a recording', pdf: 'a PDF file', office: 'an Office document', packed: 'a packed file' };
/** Stands in the place of the words of a file that has none. */
export const noTextLine = (kind: string, size: number, key: string) => `[no text: ${KINDS[kind] ?? 'a file of another kind'}, ${counted(size)} bytes. To have it as a file: records read ${key} --into <file>]`;
export const UNREADABLE = '[this could not be read]';
