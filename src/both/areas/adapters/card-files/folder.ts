import { readFile, readdir, readlink, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fromJson } from '../../../json.ts';
import { NOT_READABLE, cardsFrom, isCard } from '../../domain/card.ts';
import { foldersOn, withFolders } from '../../domain/whose.ts';
import type { CardFiles } from '../../ports/card-files.ts';

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** Only a plain file is opened: a pipe under the name of a card would hold the reading for ever. */
async function said(path: string) {
  try {
    return (await stat(path)).isFile() ? fromJson(await readFile(path, 'utf8')) : NOT_READABLE;
  } catch (error) {
    if (!codeOf(error)) throw error;
    return NOT_READABLE;
  }
}

/** A computer without the folder has no cards. A folder that is there and cannot be listed is a fault. */
async function namesIn(folder: string) {
  try {
    return (await readdir(folder)).filter(isCard);
  } catch (error) {
    if (codeOf(error) !== 'ENOENT') throw error;
    return [];
  }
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

/** `home` is that of the person, which `~` on a card means. Whoever asks for nobody's folders leaves it out. */
export const cardsIn = (folder: string, here: string, home?: string): CardFiles => ({
  read: async () => {
    const files = await Promise.all((await namesIn(folder)).map(async (name) => [name, await said(join(folder, name))] as const));
    const all = cardsFrom(Object.fromEntries(files), here);
    if (home === undefined) return all;
    const names = new Map(await Promise.all(foldersOn(all, home).map(async (one) => [one, await namesOf(one)] as const)));
    return withFolders(all, home, (one) => names.get(one)!);
  },
  namesOf,
});
