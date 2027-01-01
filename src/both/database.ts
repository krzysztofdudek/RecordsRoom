import { accessSync, closeSync, constants, existsSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Somebody who opens or closes the same file holds it for a moment. */
const BUSY_MS = 5000;

/** `fullfsync`: on macOS a plain sync stops in the drive's own memory. */
export function openToWrite(path: string) {
  const file = new DatabaseSync(path, { timeout: BUSY_MS });
  try {
    file.exec('pragma journal_mode = wal; pragma synchronous = full; pragma fullfsync = on; pragma checkpoint_fullfsync = on; pragma secure_delete = on; pragma temp_store = memory');
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
}

/** Whether the program that keeps this file has ended and took its journal in. */
export const isClosed = (path: string) => !existsSync(`${path}-wal`);
/** Only to read what another program keeps. Of a closed one the file is opened as one that nobody changes, or SQLite would lay a journal beside it. Whoever reads asks afterwards whether it is closed still, and waits for nobody who holds it, but comes back. */
export function openToRead(path: string) {
  const address = pathToFileURL(path);
  if (isClosed(path)) address.search = 'immutable=1';
  return new DatabaseSync(address, { readOnly: true });
}
/** Whether a table has each of these columns, of these types. */
export function isFormed(file: DatabaseSync, table: string, columns: Record<string, string>) {
  const there = new Map(file.prepare('select name, type from pragma_table_info(?)').all(table).map(({ name, type }) => [name, type]));
  return Object.entries(columns).every(([name, type]) => there.get(name) === type);
}
/** What stands between `begin` and `end` goes to the disk together. After `hold` it waits there, for all of them to go with `settle`. */
export function together() {
  let isHeld = false;
  const waiting = new Set<DatabaseSync>();
  return {
    begin: (file: DatabaseSync) => { if (!waiting.has(file)) file.exec('begin'); },
    end: (file: DatabaseSync) => { if (isHeld) waiting.add(file); else file.exec('commit'); },
    hold: async () => { isHeld = true; },
    settle: async () => {
      isHeld = false;
      for (const file of waiting) file.exec('commit');
      waiting.clear();
    },
  };
}

/** Whether somebody else holds the file just now. */
export const isHeld = (error: unknown) => [5, 6].includes(((error as { errcode?: number }).errcode ?? 0) & 0xff);
/** Whether SQLite said it, and no mistake of ours in between. */
export const isFromTheFile = (error: unknown) => (error as { errcode?: number }).errcode !== undefined;

/** Gives some of what was deleted back to the disk, no more than so many pages, for they stand in the journal first and need room there. Whether more can go back. */
export function shrinkStep(file: DatabaseSync, pages: number) {
  const free = () => (file.prepare('pragma freelist_count').get() as { freelist_count: number }).freelist_count;
  const before = free();
  if (before) file.exec(`pragma incremental_vacuum(${pages})`);
  settleJournal(file);
  const left = free();
  return left > 0 && left < before;
}

/** A second file with the same rows, those too that stand only in the journal, while others go on with the first. */
export function copyInto(path: string, to: string) {
  const file = openToWrite(path);
  try {
    file.prepare('vacuum into ?').run(to);
  } finally {
    file.close();
  }
  openToWrite(to).close();
}

/** Brings the journal into the file. Closing does that too, and says nothing when it fails. */
export const settleJournal = (file: DatabaseSync) => file.exec('pragma wal_checkpoint(truncate)');

const forgetJournal = (path: string) => { for (const name of [`${path}-wal`, `${path}-shm`]) rmSync(name, { force: true }); };
const forget = (path: string) => {
  rmSync(path, { force: true });
  forgetJournal(path);
};

/**
 * A new file with the same rows takes the place of this one, which is closed. SQLite overwrites what is deleted, but not
 * the copies it left behind when it moved rows from one page to another.
 */
export function writeAnew(file: DatabaseSync, path: string) {
  const half = `${path}.new`;
  forget(half);
  try {
    file.prepare('vacuum into ?').run(half);
    // Two that open a file without a journal at once cannot both give it one.
    openToWrite(half).close();
    const handle = openSync(half, 'r+');
    fsyncSync(handle);
    closeSync(handle);
    settleJournal(file);
  } catch (error) {
    forget(half);
    throw error;
  }
  file.close();
  // A reader that found no file here would make an empty one, and so it is never gone.
  forgetJournal(path);
  renameSync(half, path);
  return openToWrite(path);
}

/**
 * Whether SQLite says that a file is not what was written: corrupt or no database, or, as one changed byte in its head makes
 * it, of an unknown format or only to be read, or a disk that no longer gives back its first page. The number of an unknown
 * format is that of every other mistake too, such as a table that is not there yet, so its words decide.
 */
export function isDamage(error: unknown) {
  const { errcode = 0, message } = error as { errcode?: number; message?: string };
  return [11, 26].includes(errcode & 0xff) || [8, 8458].includes(errcode) || errcode === 1 && message === 'unsupported file format';
}

/** Whether there was no room. SQLite says so of a full disk, but of a quota that is used up only that a write failed, or that the index of the journal did not grow. */
export function isFull(error: unknown) {
  const { errcode = 0, code } = error as { errcode?: number; code?: string };
  return (errcode & 0xff) === 13 || [778, 4874].includes(errcode) || code === 'ENOSPC';
}

/** Whether the file, or one that SQLite keeps beside it, is there and this account may not open it. SQLite says the same when a full disk has no room for those. */
export function isShut(path: string, error: unknown) {
  if (((error as { errcode?: number }).errcode! & 0xff) !== 14) return false;
  try {
    return [path, `${path}-wal`, `${path}-shm`].filter((one) => existsSync(one)).some((one) => {
      accessSync(one, constants.R_OK);
      return !statSync(one).isFile();
    });
  } catch {
    // No permission, which is what was asked.
    return true;
  }
}

/** Held until this process ends, however it ends, and refused while anybody holds it. Nothing stands in the file. */
export function holdAlone(path: string) {
  const hold = () => {
    const file = new DatabaseSync(path);
    try {
      // On a file that may only be read SQLite grants this lock to everybody. Only what asks to write tells, and this writes nothing.
      file.exec('begin exclusive; pragma incremental_vacuum(1)');
      return file;
    } catch (error) {
      file.close();
      throw error;
    }
  };
  try {
    return hold();
  } catch (error) {
    if (!isDamage(error)) throw error;
    // Emptied and never removed, for another may hold it by now. Not done to a sound one: closing it gives up this process's own lock.
    closeSync(openSync(path, 'w'));
    return hold();
  }
}

/** Opens a file, reads it through once when `isRead`, and makes its tables. */
function openSound(path: string, tables: string, isRead = true) {
  const file = openToWrite(path);
  try {
    if (isRead) {
      const { quick_check: found } = file.prepare('pragma quick_check').get() as { quick_check: string };
      if (found !== 'ok') throw Object.assign(new Error('damaged'), { errcode: 11 });
    }
    file.exec(tables);
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
}

/** Whether a file that nobody can make again is there, is what was written, and has a row for this question. */
export function isSound(path: string, question: string) {
  if (!existsSync(path)) return false;
  let file;
  try {
    file = openSound(path, '');
    return file.prepare(question).get() !== undefined;
  } catch (error) {
    // The table is not there.
    if (isDamage(error) || (error as { errcode?: number }).errcode === 1) return false;
    throw error;
  } finally {
    file?.close();
  }
}

const stampOf = (path: string) => { const { size, mtimeMs } = statSync(path); return `${size} ${mtimeMs}`; };
/** A reader that was ended leaves an empty journal, which holds nothing. */
const isTakenIn = (path: string) => !statSync(`${path}-wal`, { throwIfNoEntry: false })?.size;
const reportOf = (path: string) => `${path}.damaged`;
/** Whoever only reads a file that is made from others says so here, for the one who keeps it reads it through at its next start. */
export const reportDamage = (path: string) => writeFileSync(reportOf(path), '');

/** Whether the file is as `closeDerived` left it. The mark goes before anything is written, also at a power cut, so that it is there only after an end that went well. */
function takeMark(path: string) {
  const mark = `${path}.sound`;
  if (!existsSync(mark)) return false;
  const isSo = !existsSync(reportOf(path)) && existsSync(path) && isTakenIn(path) && readFileSync(mark, 'utf8') === stampOf(path);
  rmSync(mark);
  const folder = openSync(dirname(path), 'r');
  try {
    fsyncSync(folder);
  } finally {
    closeSync(folder);
  }
  return isSo;
}

/** For a file that can be made again from others: a damaged one gives way to an empty one. To read one of gigabytes through takes minutes, so that is done only when `closeDerived` did not end it last, or a reader found it damaged. */
export function openDerived(path: string, tables: string) {
  const isRead = !takeMark(path);
  let file;
  try {
    file = openSound(path, tables, isRead);
  } catch (error) {
    if (!isDamage(error)) throw error;
    forget(path);
    file = openSound(path, tables);
  }
  rmSync(reportOf(path), { force: true });
  return file;
}

/** Closes a file of `openDerived`, and marks it when its journal was taken into it. */
export function closeDerived(file: DatabaseSync, path: string) {
  file.close();
  if (isTakenIn(path)) writeFileSync(`${path}.sound`, stampOf(path));
}

/** For a file that nobody else can make again, and that gives its room back to the disk. A damaged one is put beside, with its journal, and an empty one takes its place. */
export function openKept(path: string, tables: string) {
  const open = () => {
    // It has to be said before the first table is made. Only then, for closing the file takes its journal away, and on a full disk there is no room to make that again.
    if (!existsSync(path) || !statSync(path).size) {
      const file = new DatabaseSync(path);
      file.exec('pragma auto_vacuum = incremental; vacuum');
      file.close();
    }
    return openSound(path, tables);
  };
  try {
    return open();
  } catch (error) {
    if (!isDamage(error)) throw error;
    let n = 1;
    while (existsSync(`${path}.damaged-${n}`)) n += 1;
    for (const end of ['-wal', '-shm', '']) if (existsSync(`${path}${end}`)) renameSync(`${path}${end}`, `${path}.damaged-${n}${end}`);
    return open();
  }
}
