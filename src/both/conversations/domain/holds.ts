import { claudeLine } from './claude.ts';
import { claudeTells } from './claude-tells.ts';
import { insideOf, OLDER } from './older.ts';
import { rowLine, rowTells } from './t3.ts';
import type { Said } from './who.ts';

export type Kind = 'words' | 'command' | 'result' | 'thinking' | 'usage' | 'picture given' | 'picture taken' | 'document given';
/** `id` is the one that the agent's program gave: that of the message, or for a command, its result and what a tool took, that of the call. */
export type Part = { is: Kind; id?: string };
/** A line that only the program needs holds no part. `strange`: something in it has a form that nobody knows here, and `parts` is what was known all the same. `program`: the agent's, in which the conversation goes on. */
export type Holds = { parts: Part[]; strange?: true; program?: string };

/**
 * `said`: each text that somebody or an agent said. `title`: how the conversation is called from here on, `given` by a person or by a program. `unread`: something may be said in it that is not in `said`, such as in a document or in a form that nobody knows here.
 * `back`: the person took its turn back. `same` is alike for a message and its copy in another conversation, and only the copy is `copied`.
 */
export type Line = { holds: Holds; said: Said[]; title?: { text: string; given: boolean }; unread?: true; back?: true; same?: string; copied?: true };
/** What a line says of itself. `version` is the time that T3 gave a row, for a line of Claude Code never changes. */
export type Tells = { id?: string; version?: string; said?: string; folder?: string };

/** Nothing for a source whose lines are not read yet, and for a line that is too long. */
export function lineOf(source: string, text: string): Line | undefined {
  const inside = source === OLDER ? insideOf(text) : undefined;
  if (inside) return lineOf(inside.source, inside.text);
  return source === 'claude-code' ? claudeLine(text) : source === 't3' ? rowLine(text) : undefined;
}
/** Nothing for a source whose lines are not read yet. */
export function holdsOf(source: string, text: string): Holds | undefined {
  const inside = source === OLDER ? insideOf(text) : undefined;
  if (inside) return holdsOf(inside.source, inside.text);
  return ['claude-code', 't3'].includes(source) ? lineOf(source, text)?.holds ?? { parts: [], strange: true } : undefined;
}
export const tellsOf = (source: string, text: string): Tells => source === 't3' ? rowTells(text) : claudeTells(text);
