import type { T3File } from '../../../both/conversations/offers.ts';

/** What the disk says of the thing at a path itself, not of where it leads. `names`: under so many names it stands. `changed`: when it or its name was last another, in milliseconds. `real`: its path without any link. */
export type Facts = { isFile: boolean; isOwn: boolean; names: number; changed: number; size: number; real: string };
/** The folders without any link: where Claude Code keeps its results, and T3 what was attached. */
export type Roots = { results: string; attached: string };

/** Without `..`, and from the root on, so it says itself where it leads. */
export const isPlain = (path: string) => path.startsWith('/') && !path.includes('\0') && path.split('/').slice(1).every((one) => !['', '.', '..'].includes(one));

/** Whether macOS asks the person before a program may open what lies there: in three folders of a home, among the things of other programs and of iCloud, and on another disk. Until they answer, which may be never, the program waits, and nobody asked for that. */
export const macAsks = (path: string) => /^(\/System\/Volumes\/Data)?(\/Users\/[^/]+\/(Desktop|Documents|Downloads|Library)|\/Volumes)(\/|$)/i.test(path);

/** How T3 0.1.18 writes the id of a thread in the id of what was attached to it. */
const formOf = (thread: string) => thread.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/-+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 80).replace(/[-_]+$/g, '');
/** What it puts behind that: a number that no other has, and at times the ending of the name. */
const BEHIND = /^-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(-[a-z0-9]{1,10})?$/;

/** Of these names the one under which T3 keeps what was attached. It puts an ending behind the id, and beside the file may stand half of it, or its text, with another ending behind that. A message that another thread's id stands in names nothing. */
export function attachedAs(names: string[], { path: id, thread = '' }: T3File) {
  const form = formOf(thread);
  if (!form || !id.startsWith(form) || !BEHIND.test(id.slice(form.length))) return 'elsewhere';
  const all = names.filter((name) => name.startsWith(`${id}.`) && /^\.[a-z0-9]{1,10}$/.test(name.slice(id.length)) && !name.endsWith('.part'));
  return all.length === 1 ? { name: all[0]! } : 'gone';
}

/**
 * Why this is not the file that the row names, if it is not. A path in a row is only what somebody wrote there. So no link
 * is followed at its end, nothing is read that another person or another name has too, and a result or what was attached lies
 * only where its program puts it, a result in the folder of a conversation of its own thread.
 */
export function whyNot({ is, at, size, sessions = [] }: T3File, facts: Facts, { results, attached }: Roots): 'gone' | 'elsewhere' | undefined {
  if (!facts.isFile || !facts.isOwn || facts.names !== 1) return 'elsewhere';
  const [, last, ...above] = facts.real.startsWith(`${results}/`) ? facts.real.slice(results.length + 1).split('/').toReversed() : [];
  if (is === 'result' && !(last === 'tool-results' && above.some((folder) => sessions.includes(folder)))) return 'elsewhere';
  if (is === 'attached' && facts.real.slice(0, facts.real.lastIndexOf('/')) !== attached) return 'elsewhere';
  // A moment that nobody can read is no proof either.
  return facts.changed <= Date.parse(at) && (is !== 'attached' || facts.size === size) ? undefined : 'gone';
}
