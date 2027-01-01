import { BOX_ANSWERED, rowText } from '../../../../src/both/conversations/offers.ts';
import type { NotRead, SourceT3, Stamp } from '../../../../src/taker/sources/ports/source-t3.ts';
import { filesOf, type Beside, type Lying } from './files-of-t3.ts';
/** In what T3 keeps of these no field is called threadId. */
const NAMELESS = new Set(['threads', 'provider_threads']);

type Value = string | number | null;
export type Columns = Record<string, Value>;
type Table = 'threads' | 'messages' | 'turn_items' | 'runs' | 'provider_threads' | 'subagents' | 'runtime_requests';
/** T3 as its database shows it. `not`: why nobody can read it just now. `spoiled`: threads of which the disk does not give back the rows. `began`: in which project each thread did. `commands`: what T3 carried out, in its order, whatever the clock said, each with the time when it began. `slow`: so many seconds ago the command that ends now began, and T3 looked at the clock only then. `nodes`: the turn to which the node of each question box belongs. In a table that nobody reads anything may change. */
export type T3 = { not?: NotRead; spoiled: Set<string>; began: Map<string, string>; commands: { thread: string; type: string; id: string; at: string }[]; slow: number; projects: Map<string, { title: string; folder: string; gone?: string }>; tables: Record<Table, Map<string, Columns>>; nodes: Map<string, string | null>; unread: string; rowid: number; beside: Beside };
export const newT3 = (): T3 => ({ spoiled: new Set(), began: new Map(), commands: [], slow: 0, projects: new Map(), tables: { threads: new Map(), messages: new Map(), turn_items: new Map(), runs: new Map(), provider_threads: new Map(), subagents: new Map(), runtime_requests: new Map() }, nodes: new Map(), unread: '', rowid: 0, beside: { at: new Map(), settings: '{}' } });

type Fields = Record<string, unknown>;
/** `run` is the turn, and `at` when it was said. Everything else stands in what the row keeps as JSON. */
type Given = Fields & { run?: string | null; at?: string };

/** What the program does with its own rows. Each of its writes gives the thread another time. */
export function t3Program(t3: T3, clock: () => string) {
  const now = () => new Date(Date.parse(clock()) - t3.slow * 1000).toISOString();
  const { projects, tables } = t3;
  const touch = (thread: string) => { tables.threads.get(thread)!.updated_at = now(); };
  const put = (table: Table, id: string, thread: string, columns: Columns, kept: Fields) => {
    tables[table].set(id, { ...tables[table].get(id), ...columns, thread_id: thread, payload_json: JSON.stringify({ id, ...NAMELESS.has(table) ? {} : { threadId: thread }, ...kept }) });
    touch(thread);
  };
  const carriedOut = (thread: string, type: string, id = `command-${t3.commands.length}`) => { t3.commands.push({ thread, type, id, at: now() }); };
  const thread = (id: string, project: string, title = 'Returns', more: Fields = {}) => {
    const before = tables.threads.get(id);
    const at = String(before?.created_at ?? now());
    if (!t3.began.has(id)) {
      t3.began.set(id, project);
      carriedOut(id, 'thread.create');
    }
    tables.threads.set(id, { project_id: project, title, default_provider: 'claudeAgent', runtime_mode: 'full-access', interaction_mode: 'default', created_at: at, archived_at: null, deleted_at: null });
    put('threads', id, id, {}, { ...before ? JSON.parse(String(before.payload_json)) as Fields : {}, projectId: project, title, createdAt: at, updatedAt: now(), createdBy: 'user', creationSource: 'web', ...more });
  };
  return {
    project: (id: string, folder: string, title = id) => { projects.set(id, { title, folder }); },
    /** The project is deleted. T3 keeps its row. */
    drops: (id: string) => { projects.set(id, { ...projects.get(id)!, gone: now() }); },
    thread,
    /** The thread goes to another project, or in the same one to another folder, unless a turn of it runs. */
    moves: (id: string, project: string, how = 'thread.workspace.move') => {
      if ([...tables.runs.values()].some((row) => row.thread_id === id && row.completed_at === null)) return;
      thread(id, project, String(tables.threads.get(id)!.title));
      carriedOut(id, how);
    },
    /** The thread gets another title where it is, and whatever else is given. */
    titles: (id: string, title: string, more: Fields = {}) => thread(id, String(tables.threads.get(id)!.project_id), title, more),
    /** Somebody gives the lost folder of a project a new place, and T3 notes that for each of its threads. */
    repairs: (id: string) => {
      touch(id);
      carriedOut(id, 'thread.workspace.move', `repair-project-directory-session:${id}:${t3.commands.length}`);
    },
    /** One message is gone from its thread. */
    removes: (thread: string, id: string) => {
      tables.messages.delete(id);
      touch(thread);
    },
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
      if (role === 'user' && !tables.messages.has(id)) carriedOut(thread, 'message.dispatch');
      put('messages', id, thread, { run_id: run, node_id: null, role: String(role), streaming: Number(streaming), created_at: created, updated_at: at ?? now(), search_text: text }, { createdBy: 'user', creationSource: 'web', runId: run, nodeId: null, role, text, attachments: [], streaming, createdAt: created, updatedAt: at ?? now(), ...more });
    },
    /** An entry: a call with its result, a question box, thinking and so on. */
    entry: (thread: string, id: string, type: string, { run = 'run-1', status = 'completed', at, ...more }: Given = {}) => {
      const ordinal = Number(tables.turn_items.get(id)?.ordinal ?? ++t3.rowid);
      put('turn_items', id, thread, { run_id: run, node_id: null, ordinal, type, status: String(status), updated_at: at ?? now(), inline_work_output: 0 }, { runId: run, nodeId: null, ordinal, type, status, startedAt: at ?? now(), completedAt: null, updatedAt: at ?? now(), ...more });
    },
    /** T3 cuts a message where one of its signs begins, and may leave half a sign: the end goes, or a part of the middle. */
    cuts: (thread: string, id: string, sign: string, where: 'end' | 'middle') => {
      const row = tables.messages.get(id)!;
      const kept = JSON.parse(String(row.payload_json)) as Fields;
      const text = String(kept.text);
      const half = text.slice(0, text.indexOf(sign) + 1);
      put('messages', id, thread, { updated_at: now() }, { ...kept, updatedAt: now(), text: where === 'end' ? `${half}… output truncated for transport` : `${half}… ${text.slice(-12)}` });
    },
    turn: (thread: string, id: string, status: string, more: Fields = {}) => {
      if (!tables.runs.has(id)) carriedOut(thread, 'message.dispatch');
      const [done, asked] = [['queued', 'running'].includes(status) ? null : now(), String(tables.runs.get(id)?.requested_at ?? now())];
      put('runs', id, thread, { ordinal: Number(tables.runs.get(id)?.ordinal ?? ++t3.rowid), provider: 'claudeAgent', status, requested_at: asked, completed_at: done, model_anchor: 0 }, { status, requestedAt: asked, completedAt: done, ...more });
    },
    /** The row of a question box. It names its turn only through a node. */
    box: (thread: string, id: string, { run = 'run-1', ...more }: Given = {}) => {
      const [node, at] = [`node-${id}`, now()];
      t3.nodes.set(node, run);
      put('runtime_requests', id, thread, { node_id: node, kind: 'user_input', status: 'resolved', created_at: at, resolved_at: at }, { nodeId: node, kind: 'user_input', status: 'resolved', createdAt: at, resolvedAt: at, ...more });
    },
    /** The row of a helper that a turn sent out. */
    helper: (thread: string, id: string, { run = 'run-1', ...more }: Given = {}) => put('subagents', id, thread, { run_id: run, status: 'completed', started_at: now(), completed_at: now(), updated_at: now() }, { runId: run, status: 'completed', startedAt: now(), completedAt: now(), updatedAt: now(), ...more }),
    /** The conversation that this program, by its driver, keeps for the thread, under this name. */
    session: (thread: string, id: string, native: string, driver = 'claudeAgent') => put('provider_threads', id, thread, { provider: driver, driver, status: 'idle', updated_at: now() }, { driver, status: 'idle', updatedAt: now(), nativeThreadRef: { driver, nativeId: native, strength: 'strong' } }),
    /** What comes now began so many seconds ago. */
    slow: (seconds: number) => { t3.slow = seconds; },
    /** This stands at that path from now on, a sign for each byte, or nothing does. */
    file: (path: string, text?: string, more: Partial<Lying> = {}) => {
      if (text === undefined) t3.beside.at.delete(path);
      else t3.beside.at.set(path, { bytes: Buffer.from(text, 'latin1'), changed: now(), ...more });
    },
    settings: (text: string) => { t3.beside.settings = text; },
    /** Something happens in a table that no taker reads. */
    elsewhere: () => { t3.unread += 'x'; },
    /** It cannot be read any more, for this reason, or it can again. */
    not: (why?: NotRead) => { if (why) t3.not = why; else delete t3.not; },
    /** The disk does not give back the rows of this thread any more, or it does again. */
    spoils: (thread: string, is = true) => { if (is) t3.spoiled.add(thread); else t3.spoiled.delete(thread); },
  };
}

const PAGE = 500;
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

const rowsIn = (t3: T3, isAsked: (row: Columns) => boolean = () => true) => (Object.keys(t3.tables) as Table[]).flatMap((table) => [...t3.tables[table]].filter(([, row]) => isAsked(row)).map(([id, row]) => {
  const back = ['messages', 'turn_items'].includes(table) && t3.tables.runs.get(String(row.run_id))?.status === 'rolled_back';
  const { type, requestId, questionAnswer } = JSON.parse(String(row.payload_json)) as Fields;
  const { attachmentsByQuestionId: given = {} } = (questionAnswer ?? {}) as { attachmentsByQuestionId?: object };
  const hasFiles = table === 'turn_items' && type === 'user_input_request' && Object.keys(given).length > 0;
  const answer = table === 'turn_items' && type === 'user_input_request' ? t3.tables.messages.get(`${BOX_ANSWERED}${requestId}`) : undefined;
  const { createdBy, creationSource } = JSON.parse(String(answer?.payload_json ?? '{}')) as Fields;
  const answered = answer && { createdBy, creationSource };
  const one = stampOf(table, id, row);
  const asked = t3.tables.runs.get(String(table === 'runtime_requests' ? t3.nodes.get(String(row.node_id)) : row.run_id))?.requested_at;
  const { startedAt } = JSON.parse(String(row.payload_json)) as Fields;
  const said = { threads: null, provider_threads: null, messages: asked ?? row.created_at, turn_items: asked ?? startedAt, subagents: asked ?? row.started_at, runs: row.requested_at, runtime_requests: asked }[table];
  return { row, back, answered, ...typeof said === 'string' ? { said } : {}, ...one, stamp: `${one.stamp}${back ? ' back' : ''}${answered ? JSON.stringify(answered) : ''}${hasFiles ? ' files' : ''}` };
}));
/** All of T3 at one moment: each row with its thread and its text, and in which project each thread is. */
export type Stood = { rows: Map<string, { thread: string; text: string; writing: boolean }>; projects: Map<string, string> };
export const stoodIn = (t3: T3): Stood => ({
  rows: new Map(rowsIn(t3).map(({ row, back, answered, id, writing }) => [id, { thread: String(row.thread_id), text: rowText({ id, row, back, answered }), writing: writing !== undefined }])),
  projects: new Map([...t3.tables.threads].map(([id, row]) => [id, String(row.project_id)])),
});

export const t3Of = (t3: T3): SourceT3 => {
  const rowsOf = (thread: string) => rowsIn(t3, (row) => row.thread_id === thread);
  const orRefused = <T>(does: () => T): T | NotRead => t3.not ?? does();
  return {
    ...filesOf(t3.beside),
    threads: async () => orRefused(() => [...t3.tables.threads].map(([id, row]) => {
      const { relationshipToParent, workflowStep } = ((JSON.parse(String(row.payload_json)) as Fields).lineage ?? {}) as Fields;
      return { id, time: String(row.updated_at), project: String(row.project_id), folder: t3.projects.get(String(row.project_id))?.folder ?? '', title: t3.projects.get(String(row.project_id))?.title ?? '', gone: text(row.deleted_at) !== null, ...relationshipToParent === 'subagent' || workflowStep === true ? { isHelper: true as const } : {} };
    })),
    conversations: async (thread) => orRefused(() => new Set([...t3.tables.provider_threads.values()].filter((row) => thread === undefined || row.thread_id === thread).map((row) => (JSON.parse(String(row.payload_json)) as { nativeThreadRef: { nativeId: string } }).nativeThreadRef.nativeId))),
    changes: async (thread, project) => orRefused(() => {
      if (t3.tables.threads.get(thread)?.project_id !== project) return 'busy';
      const its = t3.commands.filter((one) => one.thread === thread);
      const at = its.flatMap(({ type, id }, n) => ['thread.workspace.move', 'thread.project.adopt-folder'].includes(type) && !id.startsWith('repair-project-directory-session:')
        ? [{ earliest: its.slice(n).map((one) => one.at).toSorted()[0]!, latest: its.slice(0, n + 1).map((one) => one.at).toSorted().at(-1)! }] : []);
      const first = t3.began.get(thread)!;
      const { folder = '', title = '' } = t3.projects.get(first) ?? {};
      return at.length ? { at, first: { project: first, folder, title }, folders: [...new Set([...t3.projects.values()].map((one) => one.folder))] } : { at };
    }),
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
