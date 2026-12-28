import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { lstat, open, readdir, type FileHandle } from 'node:fs/promises';
import type { Listed, SourceFolders } from '../../ports/source-folders.ts';

const PIECE = 1024 * 1024;

/** A disk that does not give something is no fault of ours, and anything else is. */
function refused(error: unknown): undefined {
  if (!(error as NodeJS.ErrnoException).code) throw error;
  return undefined;
}

/** The paths that Git does not leave out, or nothing when it cannot say. */
const underGit = (folder: string) => new Promise<string[] | undefined>((done) => {
  execFile('git', ['-C', folder, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { maxBuffer: 256 * PIECE }, (failed, out) => done(failed ? undefined : out.split('\0').filter((one) => one && !one.endsWith('/') && !one.split('/').slice(0, -1).some((name) => name.startsWith('.') || name === 'node_modules'))));
});

async function walk(folder: string, below = ''): Promise<string[]> {
  const found: string[] = [];
  for (const one of await readdir(`${folder}/${below}`, { withFileTypes: true })) {
    const path = `${below}${one.name}`;
    if (one.isFile()) found.push(path);
    else if (one.isDirectory() && !one.name.startsWith('.') && one.name !== 'node_modules') found.push(...await walk(folder, `${path}/`).catch(refused) ?? []);
  }
  return found;
}

async function listed(folder: string, all: boolean): Promise<Listed[] | undefined> {
  await readdir(folder);
  const paths = !all && existsSync(`${folder}/.git`) ? await underGit(folder) : await walk(folder);
  if (!paths) return undefined;
  const found: Listed[] = [];
  for (const path of new Set(paths)) {
    const about = await lstat(`${folder}/${path}`).catch(refused);
    if (about?.isFile()) found.push({ path, size: about.size, changed: about.mtime.toISOString() });
  }
  return found;
}

async function readFrom(file: FileHandle, most: number) {
  const about = await file.stat();
  if (!about.isFile()) return undefined;
  const [sum, piece] = [createHash('sha256'), new Uint8Array(PIECE)];
  const held: Uint8Array[] = [];
  for (let at = 0; ;) {
    const { bytesRead } = await file.read(piece, 0, piece.length, at);
    if (!bytesRead) break;
    at += bytesRead;
    sum.update(piece.subarray(0, bytesRead));
    if (at <= most) held.push(piece.slice(0, bytesRead));
    else held.length = 0;
  }
  const isHeld = about.size <= most && held.reduce((so, one) => so + one.length, 0) <= most;
  return { sum: sum.digest('hex'), ...isHeld ? { bytes: Buffer.concat(held) } : {} };
}

export const foldersOnDisk = (): SourceFolders => ({
  list: (folder, all) => listed(folder, all).catch(refused),
  read: async (folder, path, most) => {
    const file = await open(`${folder}/${path}`, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW).catch(refused);
    return file && await readFrom(file, most).catch(refused).finally(() => file.close());
  },
});
