import { claudeHolds } from './claude.ts';

export type Kind = 'words' | 'command' | 'result' | 'thinking' | 'usage' | 'picture given' | 'picture taken' | 'document given';
/** `id` is the one that the agent's program gave: that of the message, or for a command, its result and what a tool took, that of the call. */
export type Part = { is: Kind; id?: string };
/** A line that only the program needs holds no part. `strange`: something in it has a form that nobody knows here, and `parts` is what was known all the same. */
export type Holds = { parts: Part[]; strange?: true };

/** Nothing for a source whose lines are not read yet. */
export const holdsOf = (source: string, text: string): Holds | undefined => source === 'claude-code' ? claudeHolds(text) : undefined;
