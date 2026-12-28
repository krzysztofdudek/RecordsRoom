import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { lstat, open, readdir, realpath, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Listed, SourceFolders } from '../../ports/source-folders.ts';

const PIECE = 1024 * 1024;

/** A disk that does not give something is no fault of ours, and anything else is. */
function refused(error: unknown): undefined {
  if (!(error as NodeJS.ErrnoException).code) throw error;
  return undefined;
}

type Paths = { paths: string[]; isPart?: true };
const isOut = (path: string) => path.split('/').slice(0, -1).some((name) => name.startsWith('.') || name === 'node_modules');

/** Why the disk does not give something. Anything else is a fault. */
function why(error: unknown): string {
  const { code } = error as NodeJS.ErrnoException;
  if (!code) throw error;
  return code;
}

const isInTree = (folder: string) => new Promise<boolean | undefined>((done) => {
  execFile('git', ['-C', folder, 'rev-parse', '--is-inside-work-tree'], (failed, out) => done(failed ? undefined : out.trim() === 'true'));
});

/** The paths that Git does not leave out, or nothing when it cannot say. */
const underGit = (folder: string) => new Promise<Paths | undefined>((done) => {
  execFile('git', ['-C', folder, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { maxBuffer: 256 * PIECE }, (failed, out, said) => done(failed ? undefined : {
    paths: out.split('\0').filter((one) => one && !one.endsWith('/') && !isOut(one)),
    ...said.includes('could not open directory') ? { isPart: true as const } : {},
  }));
});

/** Whether Git's files lie in the folder or above it. */
const hasGit = (folder: string): boolean => existsSync(`${folder}/.git`) || dirname(folder) !== folder && hasGit(dirname(folder));

async function walk(folder: string, below: string, found: Paths) {
  const inside = await readdir(`${folder}/${below}`, { withFileTypes: true }).catch(why);
  if (typeof inside === 'string') {
    if (inside !== 'ENOENT') found.isPart = true;
    return found;
  }
  for (const one of inside) {
    const path = `${below}${one.name}`;
    if (one.isFile()) found.paths.push(path);
    else if (one.isDirectory() && !one.name.startsWith('.') && one.name !== 'node_modules') await walk(folder, `${path}/`, found);
  }
  return found;
}

async function pathsIn(folder: string, all: boolean) {
  if (!all) {
    const inTree = await isInTree(folder);
    if (inTree) return underGit(folder);
    // Git's files are there and Git does not say, so nobody knows what it leaves out.
    if (inTree === undefined && hasGit(folder)) return undefined;
  }
  return walk(folder, '', { paths: [] });
}

async function listed(folder: string, all: boolean) {
  await readdir(folder);
  const root = await realpath(folder);
  const found = await pathsIn(folder, all);
  if (!found) return undefined;
  const files: Listed[] = [];
  let isPart = found.isPart;
  for (const path of new Set(found.paths)) {
    const real = await realpath(`${folder}/${path}`).catch(why);
    // A folder on the way may be a link by now, and leads elsewhere. What is no whole path is why there is none.
    const about = !real.startsWith('/') ? real : real.startsWith(`${root}/`) ? await lstat(`${folder}/${path}`).catch(why) : undefined;
    if (about === undefined) continue;
    if (typeof about === 'string') isPart ||= about !== 'ENOENT' || undefined;
    else if (about.isFile()) files.push({ path, size: about.size, changed: about.mtime.toISOString() });
  }
  return { files, ...isPart ? { isPart } : {} };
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
