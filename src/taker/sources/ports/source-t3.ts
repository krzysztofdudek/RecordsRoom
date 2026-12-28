import type { T3File } from '../../../both/conversations/offers.ts';

/** Why nothing was read. `missing`: there is no database. `busy`: somebody holds it, or T3 started meanwhile. `changed`: a table or a column that is read here is not there as it was. */
export type NotRead = 'missing' | 'busy' | 'changed' | 'unreadable';
/** `time` is another one as soon as anything in the thread is another. `folder` and `title` are those of its project. `gone`: it was deleted, and T3 has dropped its words. `isHelper`: it works for another thread, as a subagent or as a step of a workflow. */
export type Thread = { id: string; time: string; project: string; folder: string; title: string; gone: boolean; isHelper?: true };
/** A row as it stands now. `id` is its table and its own id, and of a thread its project too, for in another project it is another thing. `stamp` is another one when the row is. `writing`: it is not finished yet, and stands like this since then. `said`: when its turn was asked for, or itself when it has none. */
export type Stamp = { id: string; stamp: string; writing?: string; size: number; said?: string };
/**
 * What T3 keeps of a thread that changed its project or its folder. `at`: each of these changes in their order, whatever the
 * clock said, with the earliest time that it or anything after it has, and the latest that it or anything before it has. T3
 * changes none while a turn runs. `first`: the project in which the thread began. `folders`: those of all projects.
 */
export type Changes = { at: { earliest: string; latest: string }[]; first?: { project: string; folder: string; title: string }; folders?: string[] };
export type RowNow = Stamp & { text: string };
/** Some bytes of a file that a row names, its `size`, and where it really lies. `stamp` is another one when it is another file, or was changed. The bytes hold until the next call. `gone`: nothing is there, or not what was there when the row was written. `elsewhere`: it is none that such a row may name. */
export type Named = { path: string; stamp: string; size: number; bytes: Uint8Array } | 'gone' | 'elsewhere';
/** What T3 keeps on this computer. It is only read, each call is one short step, and between two of them nothing of it is held open. */
export type SourceT3 = {
  threads(): Promise<Thread[] | NotRead>;
  /** The ids that the agents' programs gave to the conversations of all its threads, or of this one. */
  conversations(thread?: string): Promise<Set<string> | NotRead>;
  /** `busy` as well when the thread is in another project by now. */
  changes(thread: string, project: string): Promise<Changes | NotRead>;
  /** Some rows of a thread, in their order, and with `next` more of them stand behind these. */
  stamps(thread: string, after?: string): Promise<{ rows: Stamp[]; next?: string } | NotRead>;
  /** These rows as lines of JSON. One that is gone by now is left out. `busy` as well when the thread is in another project by now. */
  rows(thread: string, project: string, ids: string[]): Promise<RowNow[] | NotRead>;
  /** So many bytes at most of a file that a row names, from there on. Each call looks anew whether it is still that one. */
  file(named: T3File, from: number, most: number): Promise<Named>;
  /** Whether it is set to delete old commands and their results. */
  deletes(): Promise<boolean>;
};
