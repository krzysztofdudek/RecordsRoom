import { claudeLine } from './claude.ts';
import { claudeTells } from './claude-tells.ts';
import { codexLine } from './codex.ts';
import { copilotLine } from './copilot.ts';
import { deskLine } from './desk.ts';
import { fieldsOf, fromJson } from '../../json.ts';
import { handedLine } from './handed.ts';
import { BY_ID, insideOf, notedWho, OLDER } from './older.ts';
import { rowLine, rowTells } from './t3.ts';
import type { Said, Who } from './who.ts';

export type Kind = 'words' | 'command' | 'result' | 'thinking' | 'usage' | 'picture given' | 'picture taken' | 'document given';
/** `id` is the one that the agent's program gave: that of the message, or for a command, its result and what a tool took, that of the call. */
export type Part = { is: Kind; id?: string };
/** A line that only the program needs holds no part. `strange`: something in it has a form that nobody knows here, and `parts` is what was known all the same. `program`: the agent's, in which the conversation goes on. */
export type Holds = { parts: Part[]; strange?: true; program?: string };

/** The person took it back, or for an answer: since when, and whether another one took its place. */
export type Back = true | { at: string; why: 'changed' | 'taken back' };
/**
 * `said`: each text that somebody or an agent said. `title`: how the conversation is called from here on, `given` by a person or by a program, or without that how this thing alone is called. `unread`: something may be said in it that is not in `said`, such as in a document or in a form that nobody knows here.
 * `native`: what the agent's program calls the conversation in which T3 has this. `back`: the person took its turn back. `same` is alike for a message and its copy in another conversation, and only the copy is `copied`.
 */
export type Line = { holds: Holds; said: Said[]; title?: { text: string; given?: boolean }; unread?: true; native?: string; back?: Back; same?: string; copied?: true };
/** What a line says of itself. `version` is the time that T3 gave a row, for a line of Claude Code never changes. */
export type Tells = { id?: string; version?: string; said?: string; folder?: string };

/** What another tool brought. What it notes that it handed to an agent says nothing. */
const toolLine = (text: string): Line | undefined => fieldsOf(fromJson(text)).kind === 'handed' ? { holds: { parts: [] }, said: [] } : handedLine(text);
const READERS: ReadonlyMap<string, (text: string, noted?: Who) => Line | undefined> = new Map([['claude-code', claudeLine], ['codex', codexLine], ['copilot', copilotLine], ['t3', rowLine], ['front-desk', deskLine], ...[...BY_ID].map((source) => [source, toolLine] as const)]);
const readLine = (source: string, text: string, noted?: Who) => READERS.get(source)?.(text, noted);
/** What the thing says that an older archive handed over. A file beside a conversation says how it is called, and what is in it was not read. */
function olderLine(text: string): Line | undefined {
  const inside = insideOf(text);
  const thing = fieldsOf(fromJson(text));
  const { kind, title, path, thread, conversation } = thing;
  if (inside) {
    const line = readLine(inside.source, inside.text, notedWho(thing));
    // Of a thread for which it knows no program, it gives the thread's own id.
    return line && kind === 'row' && typeof conversation === 'string' && conversation !== thread ? { ...line, native: conversation } : line;
  }
  if (kind === 'conversation') return { holds: { parts: [] }, said: [], ...typeof title === 'string' && title ? { title: { text: title, given: false } } : {} };
  if (kind === 'file') return { holds: { parts: [{ is: 'document given' }] }, said: [], unread: true, ...typeof path === 'string' && path ? { title: { text: path.split('/').at(-1)! } } : {} };
  return handedLine(text);
}
/** Nothing for a source whose lines are not read yet, and for a line that is too long. */
export const lineOf = (source: string, text: string): Line | undefined => source === OLDER ? olderLine(text) : readLine(source, text);
/** Nothing for a source whose lines are not read yet. */
export function holdsOf(source: string, text: string): Holds | undefined {
  const inside = source === OLDER ? insideOf(text) : undefined;
  if (inside) return holdsOf(inside.source, inside.text);
  return READERS.has(source) ? lineOf(source, text)?.holds ?? { parts: [], strange: true } : undefined;
}
export const tellsOf = (source: string, text: string): Tells => source === 't3' ? rowTells(text) : claudeTells(text);
