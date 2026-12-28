import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { BOX_ANSWERED, rowText } from '../../../../both/conversations/offers.ts';
import { isClosed, isFormed, isFromTheFile, isHeld, openToRead } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { filesBeside } from './files.ts';
import type { Changes, NotRead, RowNow, SourceT3, Stamp, Thread } from '../../ports/source-t3.ts';

type File = ReturnType<typeof openToRead>;
/** So many rows are asked for at once. */
const PAGE = 500;
const PROJECTS = 'projection_projects';
const nameOf = (table: string) => `orchestration_v2_projection_${table}`;
/**
 * Where T3 0.1.18 keeps in which project a thread began, and each command that it carried out for it. It cuts neither.
 * `result_sequence` only rises, whatever the clock says. T3 notes that the project or the folder is another one, and not
 * which of the two. When somebody gives a project's lost folder a new place, it notes that for each thread, and none went anywhere.
 */
const JOURNAL = 'orchestration_events';
const COMMANDS = 'orchestration_command_receipts';
const ITS_COMMANDS = "aggregate_kind = 'thread' and aggregate_id = ? and status = 'accepted'";
const IS_CHANGE = "command_type in ('thread.workspace.move', 'thread.project.adopt-folder') and command_id not like 'repair-project-directory-session:%'";

const turnOr = (table: string, own: string) => `coalesce((select requested_at from ${nameOf('runs')} as turns where turns.run_id = ${nameOf(table)}.run_id), ${own})`;
/** The row of a question box names its turn only through the node of its agent. Its own time may be long after the question of the person. */
const TURN_OF_BOX = `(select requested_at from ${nameOf('runs')} as turns where turns.run_id = (select nodes.run_id from ${nameOf('nodes')} as nodes where nodes.node_id = ${nameOf('runtime_requests')}.node_id))`;

/**
 * The tables in which a thread stands: what a row is called, the order in which its thread's rows are read, for which T3 has
 * an index where there are many, by what it is seen that a row is another one (T3 may write twice in the moment that a time
 * names, so its length counts too), since when it stands as it is, when it is not finished, and when it was said. A thread
 * and its agent's session get another time with every word, so of those only what they say counts.
 */
const TABLES: { table: string; id: string; by: string[]; stamp: string; writing: string; said: string; columns: Record<string, string> }[] = [
  { table: 'threads', id: 'thread_id', by: ['thread_id'], stamp: 'json_array(title, project_id, archived_at, deleted_at)', writing: 'null', said: 'null', columns: { title: 'TEXT', project_id: 'TEXT', archived_at: 'TEXT', deleted_at: 'TEXT', updated_at: 'TEXT' } },
  { table: 'messages', id: 'message_id', by: ['created_at', 'message_id'], stamp: "updated_at || ' ' || octet_length(payload_json)", writing: "iif(streaming, updated_at, null)", said: turnOr('messages', 'created_at'), columns: { run_id: 'TEXT', created_at: 'TEXT', updated_at: 'TEXT', streaming: 'INTEGER' } },
  { table: 'turn_items', id: 'turn_item_id', by: ['ordinal', 'turn_item_id'], stamp: "updated_at || ' ' || status || ' ' || octet_length(payload_json)", writing: "iif(status in ('pending', 'running', 'waiting'), updated_at, null)", said: turnOr('turn_items', "json_extract(payload_json, '$.startedAt')"), columns: { run_id: 'TEXT', ordinal: 'INTEGER', type: 'TEXT', status: 'TEXT', updated_at: 'TEXT' } },
  { table: 'runs', id: 'run_id', by: ['ordinal', 'run_id'], stamp: 'json_array(status, completed_at)', writing: "iif(completed_at is null and status <> 'rolled_back', requested_at, null)", said: 'requested_at', columns: { ordinal: 'INTEGER', status: 'TEXT', requested_at: 'TEXT', completed_at: 'TEXT' } },
  { table: 'provider_threads', id: 'provider_thread_id', by: ['provider_thread_id'], stamp: "json_array(driver, json_extract(payload_json, '$.nativeThreadRef'))", writing: 'null', said: 'null', columns: { driver: 'TEXT', updated_at: 'TEXT' } },
  { table: 'subagents', id: 'subagent_id', by: ['subagent_id'], stamp: "updated_at || ' ' || status || ' ' || octet_length(payload_json)", writing: "iif(completed_at is null, updated_at, null)", said: turnOr('subagents', 'started_at'), columns: { run_id: 'TEXT', status: 'TEXT', started_at: 'TEXT', updated_at: 'TEXT', completed_at: 'TEXT' } },
  { table: 'runtime_requests', id: 'runtime_request_id', by: ['runtime_request_id'], stamp: 'json_array(status, resolved_at)', writing: "iif(resolved_at is null, created_at, null)", said: TURN_OF_BOX, columns: { node_id: 'TEXT', kind: 'TEXT', status: 'TEXT', created_at: 'TEXT', resolved_at: 'TEXT' } },
];
/** Whether the turn of a row was taken back. T3 says so only in the row of the turn. */
const backOf = (table: string) => ['messages', 'turn_items'].includes(table) ? `exists (select 1 from ${nameOf('runs')} as turns where turns.run_id = ${nameOf(table)}.run_id and turns.status = 'rolled_back')` : '0';
/** What the message that repeats the answer of a box says of who gave it. Of a question for which its program waits, T3 may say so only there. */
const answeredOf = (table: string) => table === 'turn_items' ? `iif(type = 'user_input_request', (select json_object('createdBy', json_extract(payload_json, '$.createdBy'), 'creationSource', json_extract(payload_json, '$.creationSource')) from ${nameOf('messages')} as answers where message_id = '${BOX_ANSWERED}' || json_extract(${nameOf(table)}.payload_json, '$.requestId')), null)` : 'null';
/** The files given in a box count as something new in it, for an earlier release noted such a box and fetched none of them. */
const givenOf = (table: string) => table === 'turn_items' ? `iif(type = 'user_input_request' and json_extract(payload_json, '$.questionAnswer.attachmentsByQuestionId') <> '{}', ' files', '')` : "''";
/** All that would be read of a row. T3 keeps some words in two columns. */
const sizeIn = (file: File, table: string) => file.prepare('select name from pragma_table_info(?)').all(nameOf(table)).map(({ name }) => `coalesce(octet_length("${name}"), 0)`).join(' + ');
const stampOf = (file: File, { table, id, stamp, writing, said }: typeof TABLES[number]) => `select ${id}${table === 'threads' ? " || '/' || project_id" : ''} as id, ${stamp} || iif(${backOf(table)}, ' back', '') || coalesce(${answeredOf(table)}, '') || ${givenOf(table)} as stamp, ${backOf(table)} as back, ${answeredOf(table)} as answered, ${writing} as writing, ${said} as said, ${sizeIn(file, table)} as size`;
const isKnown = (file: File) => isFormed(file, PROJECTS, { project_id: 'TEXT', title: 'TEXT', workspace_root: 'TEXT' })
  && TABLES.every(({ table, id, columns }) => isFormed(file, nameOf(table), { [id]: 'TEXT', thread_id: 'TEXT', payload_json: 'TEXT', ...columns }))
  && isFormed(file, nameOf('nodes'), { node_id: 'TEXT', run_id: 'TEXT' })
  && isFormed(file, JOURNAL, { aggregate_kind: 'TEXT', stream_id: 'TEXT', stream_version: 'INTEGER', event_type: 'TEXT', payload_json: 'TEXT' })
  && isFormed(file, COMMANDS, { command_id: 'TEXT', aggregate_kind: 'TEXT', aggregate_id: 'TEXT', accepted_at: 'TEXT', result_sequence: 'INTEGER', status: 'TEXT', command_type: 'TEXT' });

/** One step: opened, looked whether it has the form that is read here, read and closed. */
function step<T>(path: string, work: (file: File) => T): T | NotRead {
  if (!existsSync(path)) return 'missing';
  const closed = isClosed(path);
  let file: File | undefined;
  try {
    file = openToRead(path);
    // One state of it, whatever T3 writes meanwhile.
    file.exec('begin');
    const got = isKnown(file) ? work(file) : 'changed';
    return closed && !isClosed(path) ? 'busy' : got;
  } catch (error) {
    if (!isFromTheFile(error)) throw error;
    return isHeld(error) || closed && !isClosed(path) ? 'busy' : 'unreadable';
  } finally {
    file?.close();
  }
}

const projectOf = (file: File, thread: string) => file.prepare(`select project_id as now from ${nameOf('threads')} where thread_id = ?`).get(thread)?.now;

/** `path` is its database, beside which it keeps its settings and what was attached, and `results` the folder in which Claude Code keeps its own. */
export const t3At = (path: string, results: string): SourceT3 => ({
  ...filesBeside(dirname(path), results),
  threads: async () => step(path, (file) => (file.prepare(`select thread_id as id, threads.updated_at as time, threads.project_id as project, coalesce(workspace_root, '') as folder, coalesce(projects.title, '') as title, threads.deleted_at is not null as gone, iif(json_valid(threads.payload_json), json_extract(threads.payload_json, '$.lineage.relationshipToParent') is 'subagent' or json_extract(threads.payload_json, '$.lineage.workflowStep') is 1, 0) as helper from ${nameOf('threads')} as threads left join ${PROJECTS} as projects on projects.project_id = threads.project_id`).all() as (Omit<Thread, 'gone' | 'isHelper'> & { gone: number; helper: number })[]).map(({ helper, ...one }) => ({ ...one, gone: one.gone === 1, ...helper === 1 ? { isHelper: true as const } : {} }))),
  conversations: async (thread) => step(path, (file) => new Set(file.prepare(`select json_extract(payload_json, '$.nativeThreadRef.nativeId') as id from ${nameOf('provider_threads')} where thread_id = coalesce(?, thread_id)`).all(thread ?? null).flatMap(({ id }) => typeof id === 'string' ? [id] : []))),
  changes: async (thread, project) => step(path, (file) => {
    if (projectOf(file, thread) !== project) return 'busy';
    if (!file.prepare(`select 1 from ${COMMANDS} where ${ITS_COMMANDS} and ${IS_CHANGE} limit 1`).get(thread)) return { at: [] };
    const at = file.prepare(`select earliest, latest from (select command_type, command_id, result_sequence,
      min(accepted_at) over (order by result_sequence range between current row and unbounded following) as earliest,
      max(accepted_at) over (order by result_sequence range between unbounded preceding and current row) as latest
      from ${COMMANDS} where ${ITS_COMMANDS}) where ${IS_CHANGE} order by result_sequence`).all(thread) as Changes['at'];
    const { began } = file.prepare(`select json_extract(payload_json, '$.projectId') as began from ${JOURNAL} where aggregate_kind = 'thread' and stream_id = ? and event_type = 'thread.created' order by stream_version limit 1`).get(thread) ?? {};
    const projects = file.prepare(`select project_id as id, coalesce(workspace_root, '') as folder, coalesce(title, '') as title from ${PROJECTS}`).all() as { id: string; folder: string; title: string }[];
    const { folder = '', title = '' } = projects.find(({ id }) => id === began) ?? {};
    return { at, first: { project: String(began ?? ''), folder, title }, folders: [...new Set(projects.map((one) => one.folder))] };
  }),
  stamps: async (thread, after) => step(path, (file) => {
    const { at = 0, last = [] } = fieldsOf(fromJson(after ?? '')) as { at?: number; last?: (string | number)[] };
    const rows: Stamp[] = [];
    for (let n = at; n < TABLES.length; n++) {
      const one = TABLES[n]!;
      const { table, by } = one;
      const behind = n === at && last.length ? last : [];
      const left = PAGE - rows.length;
      const found = file.prepare(`${stampOf(file, one)}, ${by.map((name, m) => `${name} as by${m}`).join()} from ${nameOf(table)} where thread_id = ? ${behind.length ? `and (${by.join()}) > (${by.map(() => '?').join()})` : ''} order by ${by.join()} limit ?`).all(thread, ...behind, left) as { id: string; stamp: string; writing: string | null; size: number; said: string | null; by0: string | number; by1?: string | number }[];
      rows.push(...found.map(({ id, stamp, writing, size, said }) => ({ id: `${table}/${id}`, stamp, ...writing === null ? {} : { writing }, size, ...said === null ? {} : { said } })));
      const end = found.at(-1);
      if (end && found.length === left) return { rows, next: JSON.stringify({ at: n, last: [end.by0, ...end.by1 === undefined ? [] : [end.by1]] }) };
    }
    return { rows };
  }),
  rows: async (thread, project, ids) => step(path, (file) => {
    if (projectOf(file, thread) !== project) return 'busy';
    const all = new Map(TABLES.map((one) => [one.table, {
      now: file.prepare(`${stampOf(file, one)} from ${nameOf(one.table)} where ${one.id} = ?`),
      row: file.prepare(`select * from ${nameOf(one.table)} where ${one.id} = ?`),
    }]));
    return ids.flatMap((name): RowNow[] => {
      const table = name.slice(0, name.indexOf('/'));
      const own = table === 'threads' ? thread : name.slice(table.length + 1);
      const now = all.get(table)!.now.get(own) as { stamp: string; writing: string | null; size: number; back: number; answered: string | null } | undefined;
      return now ? [{ id: name, stamp: now.stamp, ...now.writing === null ? {} : { writing: now.writing }, size: now.size, text: rowText({ id: name, row: all.get(table)!.row.get(own)!, back: now.back === 1, answered: fromJson(now.answered ?? '') }) }] : [];
    });
  }),
});
