import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { isDamage, openToWrite, settleJournal } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Counted } from '../../domain/count.ts';
import type { Noted, Numbered, Piece } from '../../domain/piece.ts';

/** `line` is the text while the file takes in. A packed file holds it in a block, from `at` on. */
const TABLES = ['pieces (number integer primary key, seal blob not null, about text not null, came text not null, size integer not null, line blob, block integer, at integer) strict', 'blocks (number integer primary key, bytes blob not null) strict'].map((table) => `CREATE TABLE ${table}`);

/** Raised when the files of the archive get a form that the release before cannot read. Packing writes it down, and the installer says it before it goes back. */
export const FORM = 1;

export type File = ReturnType<typeof openToWrite>;
export type Row = { number: number; seal: Uint8Array; about: string; came: string; size: number; line: Uint8Array | null; block: number | null; at: number | null };

/** Over everything a piece says, so that one byte that changed on the disk shows. */
export const sealOf = (number: number, about: string, line: Uint8Array) => createHash('sha256').update(`${number} ${about}\n`).update(line).digest();

/** JSON, because a text column would cut what stands behind a zero byte. */
export const aboutOf = ({ text: _, ...about }: Piece) => JSON.stringify(about);

/** One changed byte can make another kind of value of any column. */
export const isWhole = (row: Row, line: Uint8Array | null): line is Uint8Array => line instanceof Uint8Array && row.seal instanceof Uint8Array && sealOf(row.number, row.about, line).equals(row.seal);
export function pieceFrom(row: Row, line: Uint8Array | null): Numbered {
  if (!isWhole(row, line)) throw fault('a damaged file of the records');
  return { number: row.number, ...fieldsOf(fromJson(row.about)) as Omit<Piece, 'text'>, text: Buffer.from(line).toString('utf8') };
}

/** Without the line nothing holds it against the seal, so one that says no longer what it has to is left out. */
export function notedFrom({ number, about }: Pick<Row, 'number' | 'about'>, file: string): Noted[] {
  const { source, place, id, version, computer, names, files, sum, came, key, within, holds } = fieldsOf(fromJson(about)) as Piece;
  return [source, place, id, version, computer, sum, came, key ?? '', within ?? '', ...names === undefined ? [] : Array.isArray(names) ? names : [names, null], ...files === undefined ? [] : Array.isArray(files) ? files.map((one) => fieldsOf(one).of) : [null], ...holds === undefined ? [] : Array.isArray(fieldsOf(holds).parts) ? holds.parts.map((one) => fieldsOf(one).id ?? '') : [null]].every((one) => typeof one === 'string') ? [{ source, place, id, version, computer, names, ...files === undefined ? {} : { files }, sum, came, key, within, ...holds === undefined ? {} : { holds }, number, file }] : [];
}

/** The checksums that stand beside a line, as far as it can still be read. Every one counts, also under a name that a changed byte made strange. */
export function namedIn(about: unknown): string[] | undefined {
  if (typeof about !== 'string') return undefined;
  const { source, files = [] } = fieldsOf(fromJson(about));
  const isNamed = (one: unknown) => typeof fieldsOf(one).sum === 'string' || typeof fieldsOf(one).not === 'string';
  return typeof source === 'string' && Array.isArray(files) && files.every(isNamed) ? about.match(/[0-9a-f]{64}/g) ?? [] : undefined;
}

/** Only for a line that was held against its seal, or is about to go. */
export const countedFrom = ({ about }: Pick<Row, 'about'>) => fieldsOf(fromJson(about)) as Counted;

/** Whether work on a file failed because it is not what was written. A number too big for a number is damage too. */
export const isDamaged = (error: unknown) => isDamage(error) || (error as { errcode?: number }).errcode === 1 || (error as Error).name === 'Fault' || (error as { code?: string }).code === 'ERR_OUT_OF_RANGE';

/** So that a new name in a folder is on the disk too. */
export function settle(folder: string) {
  const handle = openSync(folder, 'r');
  try {
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

export const forget = (path: string) => { for (const name of [path, `${path}-wal`, `${path}-shm`]) rmSync(name, { force: true }); };

/** What was removed under the new name is off the disk before the name is given, so that a power cut cannot bring back only that. */
export function giveName(from: string, to: string) {
  settle(dirname(to));
  renameSync(from, to);
  settle(dirname(to));
}

/** A file is made under another name and gets its own when it is whole. So a named file without its tables is damaged. */
export function make(path: string, fill: (file: File) => void = () => {}) {
  const half = `${path}.new`;
  forget(half);
  const file = openToWrite(half);
  try {
    file.exec(TABLES.join('; '));
    fill(file);
    settleJournal(file);
  } finally {
    file.close();
  }
  // SQLite would lay a journal whose file is gone over the new one.
  forget(path);
  giveName(half, path);
}

export function opened(path: string) {
  if (!existsSync(path)) throw fault('a damaged file of the records');
  const file = openToWrite(path);
  try {
    const tables = file.prepare('select sql from sqlite_master order by rowid').all().map(({ sql }) => sql);
    if (tables.join() !== TABLES.join()) throw fault('a damaged file of the records');
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
}

/** Opened to write also for reading: a reader leaves the journal's files behind, under a name the file may lose. */
export function reading<T>(path: string, work: (file: File) => T) {
  const file = opened(path);
  try {
    return work(file);
  } finally {
    file.close();
  }
}

export const highestIn = (file: File) => (file.prepare('select coalesce(max(number), 0) as n from pieces').get() as { n: number }).n;
