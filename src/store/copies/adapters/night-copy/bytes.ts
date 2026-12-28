import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, readSync, rmSync, writeSync } from 'node:fs';
import { isDamage, isFromTheFile, isFull, isShut } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Failure, Night } from '../../domain/night.ts';

const STEP = 1024 * 1024;
/** One step ends after so many bytes, or files. */
export const BYTES = 64 * STEP;
export const FILES = 500;
export const LISTING = 'copy.json';
export const ORDERS = 'orders.sqlite';
/** The one that is being made, or waits for a word. */
export const OTHER = 'new';
/** Each closed file lies here once, by its checksum. */
export const CLOSED = 'closed';
/** By the number the counter had, with a letter when one before had the same. */
export const TAKEN = /^\d+[a-z]?$/;

export const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder).toSorted() : [];
export const sumOf = (text: string) => createHash('sha256').update(text).digest('hex');
export function on<T>(path: string, flags: string, work: (file: number) => T) {
  const file = openSync(path, flags, 0o600);
  try {
    return work(file);
  } finally {
    closeSync(file);
  }
}
export const settle = (path: string) => on(path, 'r', fsyncSync);

/** The checksum of a file, which is copied on the way when `to` is given. */
export function summed(path: string, to?: number) {
  return on(path, 'r', (file) => {
    const sum = createHash('sha256');
    const room = Buffer.allocUnsafe(STEP);
    for (let size = readSync(file, room); size; size = readSync(file, room)) {
      const bytes = room.subarray(0, size);
      sum.update(bytes);
      if (to !== undefined) for (let at = 0; at < size;) at += writeSync(to, bytes, at);
    }
    return sum.digest('hex');
  });
}
/** Copies a file, and gives its checksum once it is on the disk. */
export const copyFlushed = (path: string, to: string) => on(to, 'w', (file) => {
  const sum = summed(path, file);
  fsyncSync(file);
  return sum;
});

/** A listing whose own checksum is not right is none. */
function listingIn(folder: string): Night | undefined {
  const path = `${folder}/${LISTING}`;
  if (!existsSync(path)) return undefined;
  const { sum, night } = fieldsOf(fromJson(readFileSync(path, 'utf8')));
  return night && sum === sumOf(JSON.stringify(night)) ? night as Night : undefined;
}
export const listing = { of: listingIn, text: (night: Night) => JSON.stringify({ sum: sumOf(JSON.stringify(night)), night }) };
/** The copies that count, the newest first. */
export const takenIn = (place: string) => namesIn(place).filter((name) => TAKEN.test(name))
  .flatMap((name) => { const night = listingIn(`${place}/${name}`); return night ? [{ name, night }] : []; }).toSorted((a, b) => a.night.at < b.night.at ? 1 : -1);

/** The one that was made or begun goes, and each closed file that no copy names which counts. */
export function dropOther(place: string) {
  rmSync(`${place}/${OTHER}`, { recursive: true, force: true });
  const taken = namesIn(place).filter((name) => TAKEN.test(name)).map((name) => listingIn(`${place}/${name}`));
  // One whose listing is damaged may still name them, and somebody could want to put it together by hand.
  if (!taken.every((night) => night !== undefined)) return;
  const named = new Set(taken.flatMap(({ files }) => files.map(({ sum }) => sum)));
  for (const one of namesIn(`${place}/${CLOSED}`)) if (!named.has(one)) rmSync(`${place}/${CLOSED}/${one}`);
}

/** Whether this file, or the disk under it, does not give back what is in it, or this account may not open it. */
export function isUnreadable(path: string, error: unknown) {
  const { errcode = 0, syscall = '', code = '' } = error as { errcode?: number; syscall?: string; code?: string };
  // SQLite says that a disk failed a read, or gave less than there should be.
  return isDamage(error) || isShut(path, error) || [266, 522].includes(errcode) || ['open', 'read'].includes(syscall) && ['EIO', 'EACCES', 'EPERM', 'EISDIR'].includes(code);
}

/** What only the disk or a file can cause is told, and changes nothing that counts. */
export function orFailure<T>(place: string, work: () => T): T | Failure {
  if (!existsSync(place)) return 'away';
  try {
    return work();
  } catch (error) {
    if (isFull(error)) return 'full';
    if (!isFromTheFile(error) && (error as { syscall?: string }).syscall === undefined) throw error;
    return 'failed';
  }
}
