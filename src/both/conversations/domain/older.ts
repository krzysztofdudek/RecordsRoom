import { fieldsOf, fromJson } from '../../json.ts';
import { deskPlace } from './desk.ts';
import { rowText } from './t3.ts';
import type { Who } from './who.ts';

type Fields = Record<string, unknown>;
/** The source of all that an older archive hands over. */
export const OLDER = 'older';
/** By what an older archive calls each program. */
const PROGRAMS: ReadonlyMap<unknown, string> = new Map([['Claude Code', 'claude-code'], ['Codex', 'codex'], ['Copilot', 'copilot']]);
/** By the kind of a thing that no program of an agent wrote, the source that brings such a thing here. */
const OTHERS: ReadonlyMap<unknown, string> = new Map([['message', 'teams'], ['mail', 'mail'], ['event', 'calendar'], ['meeting', 'meetings'], ['answer', 'assistant'], ['reason', 'assistant']]);
/** The sources to which another tool brings its things too. An id counts within its kind and its `from`, in whatever chat or thread the thing stands. */
export const BY_ID: ReadonlySet<string> = new Set(OTHERS.values());
/** What stands before the name in a table of T3. */
const TABLE = /^.*projection_/;

const isText = (said: unknown): said is string => typeof said === 'string' && said !== '';
const tableOf = (table: string) => table.replace(TABLE, '');

/** The row that the older archive kept, and what it is called there. It may write the key as a list, because a table may have more than one. */
function rowIn(words: string) {
  const { key, row } = fieldsOf(fromJson(words));
  const listed = isText(key) && key.startsWith('[') ? fromJson(key) : undefined;
  return { key: Array.isArray(listed) ? listed.join('/') : String(key), row: fieldsOf(row) };
}

/** A line of an agent's program or a row of T3, as its own source would have brought it, out of the thing in which an older archive hands it over. Nothing for any other thing, and for a line whose program nobody knows here. */
export function insideOf(text: string): { source: string; text: string } | undefined {
  const { kind, program, words, table } = fieldsOf(fromJson(text));
  if (typeof words !== 'string') return undefined;
  if (kind === 'line') {
    const source = PROGRAMS.get(program);
    return source === undefined ? undefined : { source, text: words };
  }
  if (kind !== 'row' || typeof table !== 'string') return undefined;
  const { key, row } = rowIn(words);
  return { source: 't3', text: rowText({ id: `${tableOf(table)}/${key}`, row }) };
}

/** Where a thing stands. */
export type Stand = { source: string; place: string; id: string };

/** Under what an agent's program and T3 bring the same thing here. An agent that another one sent out has a conversation of its own beside that one's. */
function lineStand(source: string, { conversation, words }: Fields, id: string): Stand | undefined {
  const { uuid, agentId, sessionId } = source === 'claude-code' ? fieldsOf(fromJson(String(words))) : {};
  const place = isText(agentId) ? `${isText(sessionId) ? sessionId : String(conversation)}/subagents/agent-${agentId}` : conversation;
  return isText(place) ? { source, place, id: isText(uuid) ? uuid : id } : undefined;
}
function rowStand({ thread, table, words }: Fields): Stand | undefined {
  if (!isText(table) || !isText(words)) return undefined;
  const { key, row } = rowIn(words);
  const place = isText(thread) ? thread : row.thread_id;
  // A thread that went to another project has a row for each.
  return isText(place) ? { source: 't3', place, id: `${tableOf(table)}/${key}${tableOf(table) === 'threads' ? `/${String(row.project_id)}` : ''}` } : undefined;
}

/** Where a thing of an older archive stands among all others, so that it meets the one that came from its own source. One that has no such source stays where the older archive has it. */
export function standOf({ source, place, id, text }: Stand & { text: string }): Stand {
  if (source !== OLDER) return { source, place, id };
  const thing = fieldsOf(fromJson(text));
  const { kind, program, conversation } = thing;
  const itself = { source, place, id };
  const its = PROGRAMS.get(program) ?? (program === 'T3 Code' ? 't3' : undefined);
  if (kind === 'conversation') return its !== undefined && isText(conversation) ? { source: its, place: conversation, id } : itself;
  if (kind === 'line') return its === undefined ? itself : lineStand(its, thing, id) ?? itself;
  if (kind === 'row') return rowStand(thing) ?? itself;
  // An older archive may hold an answer of Front Desk by its mark, and then it is the same one.
  const mark = kind === 'answer' && typeof thing.id === 'string' ? thing.id.replace(/^front-desk\//, '') : '';
  const desk = mark !== thing.id ? deskPlace(mark) : undefined;
  if (desk !== undefined) return { source: 'front-desk', place: desk, id: mark };
  return { ...itself, source: OTHERS.get(kind) ?? source };
}

/** By what a thing is opened: where it stands, and each name that it had. Of things that share one of these the last that was written is opened. */
export const opensBy = ({ names = [], ...thing }: Parameters<typeof standOf>[0] & { names?: string[] }) => {
  const { source, place, id } = standOf(thing);
  return [JSON.stringify([source, place, id]), ...names];
};

const PERSONS: ReadonlyMap<unknown, Who> = new Map<unknown, Who>([['typed', 'the person, typed'], ['pasted', 'pasted by the person'], ['answering', 'the person, answering'], ['spoken', 'the person, spoken']]);
const OF_OTHERS: ReadonlyMap<unknown, Who> = new Map((['an agent', 'a program', 'another person'] as const).map((who) => [who, who]));
/** For whom the older archive took whoever wrote a thing. T3 does not tell a paste from typing. */
export function notedWho({ who, who_by: by }: Fields): Who {
  const person = PERSONS.get(who);
  if (person === undefined) return OF_OTHERS.get(who) ?? 'nobody knows who';
  if (by === 'guess') return 'probably the person';
  return who === 'typed' && by === 't3' ? 'the person, typed or pasted' : person;
}
