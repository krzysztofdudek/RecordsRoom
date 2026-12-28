import { fieldsOf, fromJson } from '../../json.ts';
import { LOOKED_THROUGH } from './claude.ts';
import type { Tells } from './holds.ts';

const textOf = (said: unknown) => typeof said === 'string' && said !== '' && said.length <= 4096 && said.isWellFormed() ? said : undefined;

/** What a line of Claude Code tells of itself: its id, when it was said, and the folder in which the program stood. One that is too long to be taken apart tells nothing. */
export function claudeTells(text: string): Tells {
  const { uuid, timestamp, cwd } = text.length > LOOKED_THROUGH ? {} : fieldsOf(fromJson(text));
  return { id: textOf(uuid), version: '1', said: textOf(timestamp), folder: textOf(cwd) };
}
