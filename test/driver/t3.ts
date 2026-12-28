import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** The columns of T3 0.1.18, as they were in December 2026. */
const TABLES: Record<string, string> = {
  threads: 'thread_id TEXT primary key, project_id TEXT, title TEXT, default_provider TEXT, runtime_mode TEXT, interaction_mode TEXT, active_provider_thread_id TEXT, created_at TEXT, updated_at TEXT, archived_at TEXT, deleted_at TEXT, payload_json TEXT, provider_instance_id TEXT, fork_run_ids_json TEXT',
  messages: 'message_id TEXT primary key, thread_id TEXT, run_id TEXT, node_id TEXT, role TEXT, streaming INTEGER, created_at TEXT, updated_at TEXT, payload_json TEXT, search_text TEXT, cjk_bigrams TEXT',
  turn_items: 'turn_item_id TEXT primary key, thread_id TEXT, run_id TEXT, node_id TEXT, provider_thread_id TEXT, provider_turn_id TEXT, parent_item_id TEXT, ordinal INTEGER, type TEXT, status TEXT, updated_at TEXT, payload_json TEXT, inline_work_output INTEGER',
  runs: 'run_id TEXT primary key, thread_id TEXT, ordinal INTEGER, provider TEXT, provider_thread_id TEXT, status TEXT, requested_at TEXT, completed_at TEXT, payload_json TEXT, provider_instance_id TEXT, model_anchor INTEGER',
  provider_threads: 'provider_thread_id TEXT primary key, thread_id TEXT, owner_node_id TEXT, provider TEXT, provider_session_id TEXT, status TEXT, first_run_ordinal INTEGER, last_run_ordinal INTEGER, updated_at TEXT, payload_json TEXT, driver TEXT, provider_instance_id TEXT',
  subagents: 'subagent_id TEXT primary key, thread_id TEXT, run_id TEXT, parent_node_id TEXT, provider TEXT, provider_thread_id TEXT, child_thread_id TEXT, origin TEXT, status TEXT, started_at TEXT, completed_at TEXT, updated_at TEXT, payload_json TEXT, driver TEXT, provider_instance_id TEXT, completion_delivery_state TEXT',
  nodes: 'node_id TEXT primary key, thread_id TEXT, run_id TEXT, parent_node_id TEXT, root_node_id TEXT, kind TEXT, status TEXT, provider_thread_id TEXT, provider_turn_id TEXT, runtime_request_id TEXT, checkpoint_scope_id TEXT, started_at TEXT, completed_at TEXT, payload_json TEXT',
  runtime_requests: 'runtime_request_id TEXT primary key, thread_id TEXT, node_id TEXT, provider_turn_id TEXT, kind TEXT, status TEXT, created_at TEXT, resolved_at TEXT, payload_json TEXT',
};
/** What it keeps beside them: its journal, and the commands that it carried out. */
const BESIDE = `
  create table if not exists orchestration_events (sequence INTEGER primary key, event_id TEXT, aggregate_kind TEXT, stream_id TEXT, stream_version INTEGER, event_type TEXT, occurred_at TEXT, command_id TEXT, causation_event_id TEXT, correlation_id TEXT, actor_kind TEXT, payload_json TEXT, metadata_json TEXT, application_event_version INTEGER);
  create unique index if not exists by_version on orchestration_events (aggregate_kind, stream_id, stream_version);
  create table if not exists orchestration_command_receipts (command_id TEXT primary key, aggregate_kind TEXT, aggregate_id TEXT, accepted_at TEXT, result_sequence INTEGER, status TEXT, error TEXT, command_type TEXT);
  create index if not exists by_aggregate on orchestration_command_receipts (aggregate_kind, aggregate_id);`;
const PREFIX = 'orchestration_v2_projection_';
type Columns = Record<string, string | number | null>;
type Kept = { projects: Map<string, { title: string; folder: string; gone?: string }>; tables: Record<string, Map<string, Columns>>; nodes: Map<string, string | null>; began: Map<string, string>; commands: { thread: string; type: string; id: string; at: string }[] };

/** A database as T3 keeps one, with a journal beside it as long as it is open. */
export function openT3(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const file = new DatabaseSync(path);
  file.exec(`pragma journal_mode = wal; ${Object.entries(TABLES).map(([name, columns]) => `create table if not exists ${PREFIX}${name} (${columns})`).join('; ')};
    create table if not exists projection_projects (project_id TEXT primary key, title TEXT, workspace_root TEXT, created_at TEXT, updated_at TEXT, deleted_at TEXT);
    create table if not exists projection_unread (id text primary key);
    create index if not exists by_thread on ${PREFIX}messages (thread_id, created_at, message_id);
    create index if not exists by_ordinal on ${PREFIX}turn_items (thread_id, ordinal, turn_item_id); ${BESIDE}`);
  const put = (table: string, columns: Columns) => {
    const names = Object.keys(columns);
    file.prepare(`insert or replace into ${table} (${names.join()}) values (${names.map(() => '?').join()})`).run(...Object.values(columns));
  };
  return {
    file,
    put: (table: string, columns: Columns) => put(`${PREFIX}${table}`, columns),
    project: (id: string, title: string, folder: string) => put('projection_projects', { project_id: id, title, workspace_root: folder }),
    /** Everything in it is as it stands there. */
    has: ({ projects, tables, nodes, began, commands }: Kept) => {
      file.exec('begin');
      for (const [id, { title, folder, gone = null }] of projects) put('projection_projects', { project_id: id, title, workspace_root: folder, deleted_at: gone });
      for (const [name, rows] of Object.entries(tables)) {
        const key = /^(\w+)/.exec(TABLES[name]!)![1]!;
        file.exec(`delete from ${PREFIX}${name}`);
        for (const [id, columns] of rows) put(`${PREFIX}${name}`, { ...columns, [key]: id });
      }
      file.exec(`delete from ${PREFIX}nodes`);
      for (const [id, run] of nodes) put(`${PREFIX}nodes`, { node_id: id, run_id: run });
      file.exec('delete from orchestration_events; delete from orchestration_command_receipts');
      let version = 0;
      const notes = (thread: string, type: string, payload: object) => put('orchestration_events', { aggregate_kind: 'thread', stream_id: thread, stream_version: ++version, event_type: type, payload_json: JSON.stringify(payload) });
      for (const [thread, project] of began) {
        notes(thread, 'thread.created', { id: thread, projectId: project });
        notes(thread, 'thread.visit-recorded', { id: thread, projectId: 'elsewhere' });
      }
      // The newest is put first, so only its number says which one was carried out before the other.
      for (const [n, { thread, type, id, at }] of [...commands.entries()].toReversed()) put('orchestration_command_receipts', { command_id: id, aggregate_kind: 'thread', aggregate_id: thread, accepted_at: at, result_sequence: n, status: 'accepted', command_type: type });
      for (const [thread] of began) put('orchestration_command_receipts', { command_id: `refused-${thread}`, aggregate_kind: 'thread', aggregate_id: thread, accepted_at: '2020-01-01T00:00:00.000Z', result_sequence: 0, status: 'rejected', command_type: 'thread.workspace.move' });
      file.exec('commit');
    },
    close: () => file.close(),
  };
}
