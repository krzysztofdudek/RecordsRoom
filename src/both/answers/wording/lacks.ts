import type { Lacks } from '../domain/answer.ts';
import { counted } from './times.ts';

/** Stands where something is missing, between the words that are there. */
export function lacksLine({ how, letters, named }: Lacks) {
  if (how === 'middle') return `[T3 cut ${counted(letters)} characters out of the middle]`;
  return `[T3 kept the ${how} ${counted(letters)} characters, and ${named ? 'the file with the rest was gone' : 'names no file with the rest'}]`;
}
export const UNREADABLE = '[this could not be read]';
