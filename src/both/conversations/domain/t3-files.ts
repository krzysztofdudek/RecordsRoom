import { fieldsOf, fromJson } from '../../json.ts';

/**
 * A file that a row of T3 only names. `of` is the field that names it, or the id of what was attached. `at`: when the row was
 * done with it, so one that is newer is another file. `path` is where the row says it lies, and of what was attached its id,
 * with its `size` and the `name` it had at the person's. `sessions`: what the agents' programs call the conversations of its
 * thread. `begins`: how what the agent wrote begins, as far as T3 kept it.
 */
export type T3File = { of: string; is: 'result' | 'picture' | 'written' | 'attached'; path: string; at: string; size?: number; name?: string; thread?: string; sessions?: string[]; begins?: string };

/** What names a picture that an agent's tool looked at. */
export const LOOKED_AT = 'viewedImagePath';
/** So many files of one row are looked at. T3 lets nobody attach as many. */
const MOST = 100;
/** Where T3 0.1.18 cuts a result, in signs. */
const LONG_RESULT = 30_000;
/** What it writes behind the part of a change that it kept. */
const CUT = '\n… output truncated for transport';
/** Fewer signs do not tell one file from another. */
const ENOUGH = 1000;

const isText = (one: unknown): one is string => typeof one === 'string';
const keptIn = (text: string) => {
  const { id, row } = fieldsOf(fromJson(text));
  const { payload_json: payload, updated_at, created_at, thread_id } = fieldsOf(row);
  return { id: String(id), kept: fieldsOf(fromJson(isText(payload) ? payload : '')), updated_at, created_at, thread_id };
};

/** How the file begins that a change made anew. A change of a part says nothing about how the file begins, and neither do several. */
function beginsAs(diff: string) {
  const [, hunk, ...more] = diff.slice(0, -CUT.length).split(/^@@ /m);
  if (hunk === undefined || more.length || !/^-\d+(,\d+)? \+1(,\d+)? @@/.test(hunk)) return undefined;
  // The last line may be half of one.
  const begins = hunk.split('\n').slice(1, -1).filter((line) => /^[+ ]/.test(line)).map((line) => line.slice(1)).join('\n');
  return begins.length < ENOUGH ? undefined : begins;
}

/** The ids of the pictures that were attached to this message. */
export function picturesOf(text: string): string[] {
  const { id, kept } = keptIn(text);
  const all = id.startsWith('messages/') && Array.isArray(kept.attachments) ? kept.attachments.map(fieldsOf) : [];
  return all.flatMap((one) => one.type === 'image' && isText(one.id) ? [one.id.slice(0, 200).toWellFormed()] : []);
}

/** The files that a row names and does not hold. */
export function filesOf(text: string): T3File[] {
  if (!/savedOutputPath|viewedImagePath|truncated for transport|attachments/.test(text)) return [];
  const { id, kept, updated_at, created_at, thread_id } = keptIn(text);
  const attached = (all: unknown[], at: string) => all.slice(0, MOST).map(fieldsOf).flatMap((one): T3File[] => isText(one.id) ? [{
    of: one.id.slice(0, 200).toWellFormed(), is: 'attached', path: one.id, at, thread: String(thread_id),
    ...typeof one.sizeBytes === 'number' ? { size: one.sizeBytes } : {}, ...isText(one.name) ? { name: one.name } : {},
  }] : []);
  if (id.startsWith('messages/')) return attached(Array.isArray(kept.attachments) ? kept.attachments : [], String(created_at));
  if (!id.startsWith('turn_items/')) return [];
  const { savedOutputPath: result, viewedImagePath: picture, fileName: written, diffStr: diff, completedAt } = kept;
  const at = [completedAt, updated_at].filter(isText).toSorted()[0] ?? '';
  if (kept.type === 'user_input_request') return attached(Object.values(fieldsOf(fieldsOf(kept.questionAnswer).attachmentsByQuestionId)).filter(Array.isArray).flat(), at);
  const begins = isText(diff) && diff.endsWith(CUT) ? { begins: beginsAs(diff) } : undefined;
  return [
    ...isText(result) ? [{ of: 'savedOutputPath', is: 'result' as const, path: result, at }] : [],
    ...isText(picture) ? [{ of: LOOKED_AT, is: 'picture' as const, path: picture, at }] : [],
    ...isText(written) && begins ? [{ of: 'fileName', is: 'written' as const, path: written, at, ...begins.begins === undefined ? {} : { begins: begins.begins } }] : [],
  ];
}

type Cut = { at: string; named: boolean; said: boolean };

/**
 * Of a result that T3 may have cut: when that was, whether it names the file with the rest, and whether T3 `said` anything of
 * it. T3 0.1.18 writes the field only where something was cut, with a null when there is no file. An older one never writes
 * it, so of a long result without it nobody can tell.
 */
export function restOf(text: string): Cut | undefined {
  if (text.length < LONG_RESULT && !text.includes('savedOutputPath')) return undefined;
  const { id, kept: { type, output, savedOutputPath: path }, updated_at } = keptIn(text);
  const isCut = id.startsWith('turn_items/') && type === 'command_execution' && (path !== undefined || isText(output) && output.length >= LONG_RESULT);
  return isCut ? { at: String(updated_at), named: isText(path), said: path !== undefined } : undefined;
}

/** Which of the two tells about T3. Once it has written the field, a long result without it says nothing of itself. */
export function tellsMore(one: Cut | undefined, other: Cut | undefined) {
  if (!one || !other) return one ?? other;
  if (one.said !== other.said) return one.said ? one : other;
  return one.at < other.at ? other : one;
}

/** What a thread is given in the project where it is: its title, where its work stands, and what it is tied to. */
const GIVEN = ['title', 'branch', 'worktreePath', 'branchPullRequest', 'linkedPullRequest', 'pullRequests', 'issues', 'group', 'tags'];
/** All of these in the row of a thread, each behind its name. What is empty tells nothing, and neither does the branch that nearly every repository has. */
export function givenIn(text: string) {
  const { row } = fieldsOf(fromJson(text));
  const { title } = fieldsOf(row);
  const all: Record<string, unknown> = { ...keptIn(text).kept, title };
  return GIVEN.flatMap((name) => {
    const said = JSON.stringify(all[name] ?? null);
    return ['null', '""', '[]', '{}'].includes(said) || name === 'branch' && /^"(main|master)"$/.test(said) ? [] : [`${name} ${said}`];
  });
}
