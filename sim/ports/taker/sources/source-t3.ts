import { BOX_ANSWERED, rowText } from '../../../../src/both/conversations/offers.ts';
import type { NotRead, SourceT3, Stamp } from '../../../../src/taker/sources/ports/source-t3.ts';

type Value = string | number | null;
export type Columns = Record<string, Value>;
type Table = 'threads' | 'messages' | 'turn_items' | 'runs' | 'provider_threads' | 'subagents' | 'runtime_requests';
/** T3 as its database shows it. `not`: why nobody can read it just now. `spoiled`: threads of which the disk does not give back the rows. In a table that nobody reads anything may change. */
export type T3 = { not?: NotRead; spoiled: Set<string>; projects: Map<string, { title: string; folder: string }>; tables: Record<Table, Map<string, Columns>>; unread: string; rowid: number };
export const newT3 = (): T3 => ({ spoiled: new Set(), projects: new Map(), tables: { threads: new Map(), messages: new Map(), turn_items: new Map(), runs: new Map(), provider_threads: new Map(), subagents: new Map(), runtime_requests: new Map() }, unread: '', rowid: 0 });

type Fields = Record<string, unknown>;
/** `run` is the turn, and `at` when it was said. Everything else stands in what the row keeps as JSON. */
type Given = Fields & { run?: string | null; at?: string };

/** What the program does with its own rows. Each of its writes gives the thread another time. */
export function t3Program(t3: T3, now: () => string) {
  const { projects, tables } = t3;
  const touch = (thread: string) => { tables.threads.get(thread)!.updated_at = now(); };
  const put = (table: Table, id: string, thread: string, columns: Columns, kept: Fields) => {
    tables[table].set(id, { ...tables[table].get(id), ...columns, thread_id: thread, payload_json: JSON.stringify({ id, threadId: thread, ...kept }) });
    touch(thread);
  };
  const thread = (id: string, project: string, title = 'Returns', more: Fields = {}) => {
    const at = String(tables.threads.get(id)?.created_at ?? now());
    tables.threads.set(id, { project_id: project, title, default_provider: 'claudeAgent', runtime_mode: 'full-access', interaction_mode: 'default', created_at: at, archived_at: null, deleted_at: null });
    put('threads', id, id, {}, { projectId: project, title, createdAt: at, updatedAt: now(), createdBy: 'user', creationSource: 'web', ...more });
  };
  return {
    project: (id: string, folder: string, title = id) => { projects.set(id, { title, folder }); },
    thread,
    /** The thread goes to another project. */
    moves: (id: string, project: string) => thread(id, project, String(tables.threads.get(id)!.title)),
    /** The thread is deleted, and T3 drops all that stood in it. */
    deletes: (id: string) => {
      for (const [name, rows] of Object.entries(tables)) if (name !== 'threads') for (const [key, row] of rows) if (row.thread_id === id) rows.delete(key);
      tables.threads.get(id)!.deleted_at = now();
      touch(id);
    },
    /** What the person types in the browser, unless something else is given. */
    says: (thread: string, id: string, text: string, { run = 'run-1', at, ...more }: Given = {}) => {
      const { role = 'user', streaming = false } = more;
      const created = at ?? String(tables.messages.get(id)?.created_at ?? now());
      put('messages', id, thread, { run_id: run, node_id: null, role: String(role), streaming: Number(streaming), created_at: created, updated_at: at ?? now(), search_text: text }, { createdBy: 'user', creationSource: 'web', runId: run, nodeId: null, role, text, attachments: [], streaming, createdAt: created, updatedAt: at ?? now(), ...more });
    },
    /** An entry: a call with its result, a question box, thinking and so on. */
    entry: (thread: string, id: string, type: string, { run = 'run-1', status = 'completed', at, ...more }: Given = {}) => {
      const ordinal = Number(tables.turn_items.get(id)?.ordinal ?? ++t3.rowid);
      put('turn_items', id, thread, { run_id: run, node_id: null, ordinal, type, status: String(status), updated_at: at ?? now(), inline_work_output: 0 }, { runId: run, nodeId: null, ordinal, type, status, startedAt: at ?? now(), completedAt: null, updatedAt: at ?? now(), ...more });
    },
    turn: (thread: string, id: string, status: string, more: Fields = {}) => {
      const [done, asked] = [['queued', 'running'].includes(status) ? null : now(), String(tables.runs.get(id)?.requested_at ?? now())];
      put('runs', id, thread, { ordinal: Number(tables.runs.get(id)?.ordinal ?? ++t3.rowid), provider: 'claudeAgent', status, requested_at: asked, completed_at: done, model_anchor: 0 }, { status, requestedAt: asked, completedAt: done, ...more });
    },
    /** The conversation that this program, by its driver, keeps for the thread, under this name. */
    session: (thread: string, id: string, native: string, driver = 'claudeAgent') => put('provider_threads', id, thread, { provider: driver, driver, status: 'idle', updated_at: now() }, { driver, status: 'idle', updatedAt: now(), nativeThreadRef: { driver, nativeId: native, strength: 'strong' } }),
    /** Something happens in a table that no taker reads. */
    elsewhere: () => { t3.unread += 'x'; },
    /** It cannot be read any more, for this reason, or it can again. */
    not: (why?: NotRead) => { if (why) t3.not = why; else delete t3.not; },
    /** The disk does not give back the rows of this thread any more, or it does again. */
    spoils: (thread: string, is = true) => { if (is) t3.spoiled.add(thread); else t3.spoiled.delete(thread); },
  };
}

const PAGE = 5;
const text = (value: Value | undefined) => value ?? null;
/** The same as the statements of the real side say. */
function stampOf(table: Table, id: string, row: Columns): Stamp {
  const kept = String(row.payload_json);
  const long = Buffer.byteLength(kept);
  const size = [id, ...Object.values(row)].reduce<number>((so, one) => so + Buffer.byteLength(String(one ?? '')), 0);
  const [stamp, isWriting, since] = {
    threads: () => [[row.title, row.project_id, row.archived_at, row.deleted_at], false, null],
    messages: () => [[row.updated_at, long], row.streaming === 1, row.updated_at],
    turn_items: () => [[row.updated_at, row.status, long], ['pending', 'running', 'waiting'].includes(String(row.status)), row.updated_at],
    runs: () => [[row.status, row.completed_at], text(row.completed_at) === null && row.status !== 'rolled_back', row.requested_at],
    provider_threads: () => [[row.driver, (JSON.parse(kept) as Fields).nativeThreadRef], false, null],
    subagents: () => [[row.updated_at, row.status, long], text(row.completed_at) === null, row.updated_at],
    runtime_requests: () => [[row.status, row.resolved_at], text(row.resolved_at) === null, row.created_at],
  }[table]() as [unknown[], boolean, Value];
  return { id: `${table}/${id}${table === 'threads' ? `/${row.project_id}` : ''}`, stamp: JSON.stringify(stamp), ...isWriting ? { writing: String(since) } : {}, size };
}

export const t3Of = (t3: T3): SourceT3 => {
  const rowsOf = (thread: string) => (Object.keys(t3.tables) as Table[]).flatMap((table) => [...t3.tables[table]].filter(([, row]) => row.thread_id === thread).map(([id, row]) => {
    const back = ['messages', 'turn_items'].includes(table) && t3.tables.runs.get(String(row.run_id))?.status === 'rolled_back';
    const { type, requestId } = JSON.parse(String(row.payload_json)) as Fields;
    const answer = table === 'turn_items' && type === 'user_input_request' ? t3.tables.messages.get(`${BOX_ANSWERED}${requestId}`) : undefined;
    const { createdBy, creationSource } = JSON.parse(String(answer?.payload_json ?? '{}')) as Fields;
    const answered = answer && { createdBy, creationSource };
    const one = stampOf(table, id, row);
    return { row, back, answered, ...one, stamp: `${one.stamp}${back ? ' back' : ''}${answered ? JSON.stringify(answered) : ''}` };
  }));
  const orRefused = <T>(does: () => T): T | NotRead => t3.not ?? does();
  return {
    threads: async () => orRefused(() => [...t3.tables.threads].map(([id, row]) => ({ id, time: String(row.updated_at), project: String(row.project_id), folder: t3.projects.get(String(row.project_id))?.folder ?? '', title: t3.projects.get(String(row.project_id))?.title ?? '', gone: text(row.deleted_at) !== null }))),
    conversations: async () => orRefused(() => new Set([...t3.tables.provider_threads.values()].map((row) => (JSON.parse(String(row.payload_json)) as { nativeThreadRef: { nativeId: string } }).nativeThreadRef.nativeId))),
    stamps: async (thread, after) => orRefused(() => {
      const from = Number(after ?? 0);
      const all = rowsOf(thread).map(({ row: _, back: __, answered: ___, ...one }) => one);
      return { rows: all.slice(from, from + PAGE), ...all.length > from + PAGE ? { next: `${from + PAGE}` } : {} };
    }),
    rows: async (thread, project, ids) => orRefused(() => {
      if (t3.tables.threads.get(thread)?.project_id !== project) return 'busy';
      if (t3.spoiled.has(thread)) return 'unreadable';
      return rowsOf(thread).filter(({ id }) => ids.includes(id)).map(({ row, back, answered, ...one }) => ({ ...one, text: rowText({ id: one.id, row, back, answered }) }));
    }),
  };
};
