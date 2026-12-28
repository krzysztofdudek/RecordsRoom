import { lstat, readFile, readdir, readlink, realpath, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { NOT_READABLE, cardsFrom, filesOfBoth, isCard, type Folder } from '../../domain/card.ts';
import { foldersOn, withFolders } from '../../domain/whose.ts';
import type { CardFiles } from '../../ports/card-files.ts';

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** Only a plain file is opened: a pipe under the name of a card would hold the reading for ever. */
async function said(path: string) {
  try {
    return (await stat(path)).isFile() ? await readFile(path, 'utf8') : NOT_READABLE;
  } catch (error) {
    if (!codeOf(error)) throw error;
    return NOT_READABLE;
  }
}

async function isThere(path: string) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (codeOf(error) !== 'ENOENT') throw error;
    return false;
  }
}

/** A computer without the folder has no cards. A link that leads nowhere is a folder whose disk may be away. */
async function folderAt(path: string): Promise<Folder> {
  try {
    const names = (await readdir(path)).filter(isCard);
    return { path, files: Object.fromEntries(await Promise.all(names.map(async (name) => [name, await said(join(path, name))] as const))) };
  } catch (error) {
    if (!codeOf(error)) throw error;
    return codeOf(error) === 'ENOENT' && !await isThere(path) ? { path, files: {} } : { path };
  }
}

/** Both folders of the cards, the one into which somebody may be moving them last: a card on its way is found in one of them then. */
async function bothAt([now, before]: readonly [string, string]) {
  const old = await folderAt(before);
  return [await folderAt(now), old];
}

/** The folders in which somebody finds the cards, as the person reads them. One that cannot be listed may hold some, and without any card they belong into the one of now. */
export async function foldersOfCards(folders: readonly [string, string], home: string) {
  const found = new Map<string, string>();
  for (const { path, files } of await bothAt(folders)) {
    if (files && !Object.keys(files).length) continue;
    const place = files ? await realpath(path) : path;
    if (!found.has(place)) found.set(place, path);
  }
  return (found.size ? [...found.values()] : [folders[0]]).map((path) => path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path);
}

/** The name that `This computer.txt` gives this computer, in one of the two folders or the same in both. Else nobody knows it, and it is empty. */
export async function nameIn(folders: readonly [string, string]) {
  const said = await Promise.all(folders.map(async (folder) => {
    try {
      return (await readFile(join(folder, 'This computer.txt'), 'utf8')).trim();
    } catch (error) {
      if (!codeOf(error)) throw error;
      return codeOf(error) === 'ENOENT' ? '' : NOT_READABLE;
    }
  }));
  const [name, other] = new Set(said.filter((one) => one !== ''));
  return typeof name === 'string' && other === undefined ? name : '';
}

/** Where a link leads, or undefined when there is none here. */
async function leadsTo(path: string) {
  try {
    return await readlink(path);
  } catch (error) {
    if (!codeOf(error)) throw error;
    return undefined;
  }
}

/** More links than this lead round in a circle. */
const MOST_LINKS = 40;
/**
 * A program says of itself where it really stands, and a folder on a card may be a link to there. Followed step by step,
 * because the folder may be gone, or its disk away, and a conversation that began there still names the place.
 */
async function namesOf(folder: string) {
  if (!folder.startsWith('/')) return [folder];
  const way = folder.split('/');
  const between = new Set<string>();
  let at = '/';
  for (let links = 0; way.length;) {
    const next = join(at, way.shift()!);
    const to = links < MOST_LINKS ? await leadsTo(next) : undefined;
    if (to !== undefined) {
      links += 1;
      way.unshift(...to.split('/'));
    }
    at = to === undefined ? next : to.startsWith('/') ? '/' : dirname(next);
    if (to !== undefined) between.add(join(at, ...way));
  }
  return [folder, ...[...between].filter((one) => one !== folder && one !== at), at];
}

/** `folders`: where the cards lie now, and where they lay before. `home` is that of the person, which `~` on a card means. Whoever asks for nobody's folders leaves it out. */
export const cardsIn = (folders: readonly [string, string], here: string, home?: string): CardFiles => ({
  read: async () => {
    const all = cardsFrom(filesOfBoth(await bothAt(folders)), here);
    if (home === undefined) return all;
    const names = new Map(await Promise.all(foldersOn(all, home).map(async (one) => [one, await namesOf(one)] as const)));
    return withFolders(all, home, (one) => names.get(one)!);
  },
  namesOf,
});
