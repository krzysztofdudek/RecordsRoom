/** Where the reading of a file stands: the byte, the id of the last line that had one, how many lines without one came behind it, and how many lines there were in all. */
export type At = { byte: number; after: string; count: number; lines: number };
export const BEGINNING: At = { byte: 0, after: '', count: 0, lines: 0 };

/**
 * The id of the line that begins here, and where the next one begins. About half of the lines have none, and many of those say
 * the same word for word. Such a line is called after the last one before it that has an id, and its place behind that: `Q12+3`.
 * So the ids keep the order, and a file that is read again from its beginning, moved, or written anew without its older part
 * gives the same ones.
 */
export function named(at: At, own: string | undefined, next: number): { id: string; next: At } {
  const lines = at.lines + 1;
  if (own !== undefined) return { id: own, next: { byte: next, after: own, count: 0, lines } };
  const count = at.count + 1;
  return { id: `${at.after}+${count}`, next: { byte: next, after: at.after, count, lines } };
}
