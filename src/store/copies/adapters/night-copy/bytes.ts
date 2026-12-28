import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, readSync, writeSync } from 'node:fs';
import { isFromTheFile, isFull } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Failure, Night } from '../../domain/night.ts';

const STEP = 1024 * 1024;
/** One step ends after so many bytes, or files. */
export const BYTES = 64 * STEP;
export const FILES = 500;
export const LISTING = 'copy.json';
export const ORDERS = 'orders.sqlite';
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
