import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fromJson } from '../../../json.ts';
import { NOT_READABLE, cardsFrom } from '../../domain/card.ts';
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
    return (await readdir(folder)).filter((name) => name.endsWith('.json'));
  } catch (error) {
    if (codeOf(error) !== 'ENOENT') throw error;
    return [];
  }
}

export const cardsIn = (folder: string, here: string): CardFiles => ({
  read: async () => cardsFrom(Object.fromEntries(await Promise.all((await namesIn(folder)).map(async (name) => [name, await said(join(folder, name))] as const))), here),
});
