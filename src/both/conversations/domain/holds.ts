import { claudeLine } from './claude.ts';

export type Kind = 'words' | 'command' | 'result' | 'thinking' | 'usage' | 'picture given' | 'picture taken' | 'document given';
/** `id` is the one that the agent's program gave: that of the message, or for a command, its result and what a tool took, that of the call. */
export type Part = { is: Kind; id?: string };
/** A line that only the program needs holds no part. `strange`: something in it has a form that nobody knows here, and `parts` is what was known all the same. */
export type Holds = { parts: Part[]; strange?: true };

/** `words`: each text that somebody or an agent said. `title`: how the conversation is called from here on, `given` by a person or by a program. `unread`: something may be said in it that is not in `words`, such as in a document or in a form that nobody knows here. */
export type Line = { holds: Holds; words: string[]; title?: { text: string; given: boolean }; unread?: true };

/** Nothing for a source whose lines are not read yet, and for a line that is too long. */
export const lineOf = (source: string, text: string): Line | undefined => source === 'claude-code' ? claudeLine(text) : undefined;
/** Nothing for a source whose lines are not read yet. */
export const holdsOf = (source: string, text: string): Holds | undefined => source === 'claude-code' ? claudeLine(text)?.holds ?? { parts: [], strange: true } : undefined;
