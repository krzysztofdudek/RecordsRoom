import { accessSync, closeSync, constants, existsSync, openSync, renameSync, rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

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

/** Gives back what was deleted, in steps, for each of them stands in the journal first and needs room there. */
export function shrink(file: DatabaseSync) {
  const free = () => (file.prepare('pragma freelist_count').get() as { freelist_count: number }).freelist_count;
  for (let left = free(); left; left = free()) {
    file.exec('pragma incremental_vacuum(4096)');
    settleJournal(file);
    if (free() >= left) return;
  }
}

/** Brings the journal into the file. Closing does that too, and says nothing when it fails. */
export const settleJournal = (file: DatabaseSync) => file.exec('pragma wal_checkpoint(truncate)');

/**
 * Whether SQLite says that a file is not what was written: corrupt or no database, or, as one changed byte in its head makes
 * it, of an unknown format or only to be read, or a disk that no longer gives back its first page.
 */
export function isDamage(error: unknown) {
  const { errcode = 0 } = error as { errcode?: number };
  return [11, 26].includes(errcode & 0xff) || [1, 8, 8458].includes(errcode);
}

/** Whether there was no room. SQLite says so of a full disk, but of a quota that is used up only that a write failed, or that the index of the journal did not grow. */
export function isFull(error: unknown) {
  const { errcode = 0 } = error as { errcode?: number };
  return (errcode & 0xff) === 13 || [778, 4874].includes(errcode);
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

/** Opens a file, reads it through once, and makes its tables. */
function openSound(path: string, tables: string) {
  const file = openToWrite(path);
  try {
    const { quick_check: found } = file.prepare('pragma quick_check').get() as { quick_check: string };
    if (found !== 'ok') throw Object.assign(new Error('damaged'), { errcode: 11 });
    file.exec(tables);
    return file;
  } catch (error) {
    file.close();
    throw error;
  }
}

/** For a file that can be made again from others: a damaged one gives way to an empty one. */
export function openDerived(path: string, tables: string) {
  try {
    return openSound(path, tables);
  } catch (error) {
    if (!isDamage(error)) throw error;
    for (const name of [path, `${path}-wal`, `${path}-shm`]) rmSync(name, { force: true });
    return openSound(path, tables);
  }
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
