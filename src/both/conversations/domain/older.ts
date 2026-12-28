import { fieldsOf, fromJson } from '../../json.ts';
import { rowText } from './t3.ts';

/** The source of all that an older archive hands over. */
export const OLDER = 'older';
/** By what an older archive calls each program. */
const PROGRAMS: ReadonlyMap<unknown, string> = new Map([['Claude Code', 'claude-code'], ['Codex', 'codex'], ['Copilot', 'copilot']]);
/** What stands before the name in a table of T3. */
const TABLE = /^.*projection_/;

/** A line of an agent's program or a row of T3, as its own source would have brought it, out of the thing in which an older archive hands it over. Nothing for any other thing, and for a line whose program nobody knows here. */
export function insideOf(text: string): { source: string; text: string } | undefined {
  const { kind, program, words, table } = fieldsOf(fromJson(text));
  if (typeof words !== 'string') return undefined;
  if (kind === 'line') {
    const source = PROGRAMS.get(program);
    return source === undefined ? undefined : { source, text: words };
  }
  if (kind !== 'row' || typeof table !== 'string') return undefined;
  const { key, row } = fieldsOf(fromJson(words));
  return { source: 't3', text: rowText({ id: `${table.replace(TABLE, '')}/${String(key)}`, row: fieldsOf(row) }) };
}
