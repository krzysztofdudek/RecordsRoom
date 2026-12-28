import { constants } from 'node:fs';
import { lstat, open, realpath, stat } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { addressesIn } from '../../domain/git-config.ts';
import { macAsks } from '../../domain/mac-asks.ts';
import type { Repositories, Repository } from '../../ports/repositories.ts';

/** No settings of Git are longer, in bytes. */
const LONGEST = 1024 * 1024;
const HIDDEN = Symbol('nobody can tell');
const hidden = (): never => { throw HIDDEN; };
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

/** What this gives, or null when nothing is there. */
async function ifThere<T>(does: () => Promise<T>) {
  try {
    return await does();
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes(codeOf(error))) return null;
    throw error;
  }
}

/**
 * Reads the files of Git itself. Its program would be started for each folder, and on a Mac without the tools of a developer it
 * opens a window. `homes` are the names of the person's home folder, which is not looked at as a repository.
 */
export function repositoriesIn(homes: readonly string[], isMac = process.platform === 'darwin'): Repositories {
  const realOf = async (path: string) => {
    if (isMac && macAsks(path)) hidden();
    const real = await realpath(path);
    return isMac && macAsks(real) ? hidden() : real;
  };
  const textOf = (path: string) => ifThere(async () => {
    const file = await open(await realOf(path), constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const facts = await file.stat();
      return facts.isFile() && facts.size <= LONGEST ? await file.readFile('utf8') : hidden();
    } finally {
      await file.close();
    }
  });
  /** The addresses of the repository that begins here, and of a worktree the folder of the one that it was made from. In a worktree and in a submodule `.git` is a file that says where the rest lies. */
  const readAt = async (root: string) => {
    const its = await realOf(join(root, '.git'));
    const own = (await stat(its)).isDirectory() ? its : resolve(root, /^gitdir: *(.+?)\s*$/.exec(await textOf(its) ?? '')?.[1] ?? hidden());
    const shared = resolve(own, (await textOf(join(own, 'commondir')))?.trim() ?? '');
    const all = [await textOf(join(shared, 'config')) ?? hidden(), await textOf(join(own, 'config.worktree')) ?? ''].map(addressesIn);
    const main = shared === own ? undefined : await realOf(shared);
    return { addresses: all.flatMap((one) => one ?? hidden()), ...main === undefined ? {} : { main: basename(main) === '.git' ? dirname(main) : main } };
  };
  return {
    of: async (folder) => {
      try {
        if (!folder.startsWith('/') || isMac && macAsks(folder)) return 'unknown';
        const facts = await ifThere(() => stat(folder));
        if (!facts) return 'gone';
        let nearest: Repository | undefined;
        const also: string[] = [];
        // What lies in a repository inside a worktree stands there too.
        for (let root = folder; root !== '/' && !homes.includes(root); root = dirname(root)) {
          if (!await ifThere(() => lstat(join(root, '.git')))) continue;
          const { addresses, main } = await readAt(root);
          nearest ??= { root, addresses };
          if (main !== undefined) also.push(join(main, folder.slice(root.length)));
        }
        return nearest ? { ...nearest, ...also.length ? { also } : {} } : 'none';
      } catch (error) {
        if (error !== HIDDEN && !codeOf(error)) throw error;
        return 'unknown';
      }
    },
  };
}
