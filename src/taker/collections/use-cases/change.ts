import { dirname } from 'node:path';
import type { Collections } from '../../../both/answers/offers.ts';
import { idFor, isKeys, keptOf, LARGEST_FILE, LONGEST_TEXT, MOST_BYTES, MOST_FILES, staysOut, textIn, type Collection, WORKSPACE } from '../domain/files.ts';
import type { CollectionList } from '../ports/collection-list.ts';
import type { SourceFolders } from '../ports/source-folders.ts';
import type { MayLie } from './look.ts';

type Ports = { folders: SourceFolders; list: CollectionList; mayLie: MayLie; now: string; here: string };
/** `folder` is whole. `files` is the number of files as it was typed back. */
export type Adding = { name: string; folder: string; area: string; by: string; files?: number; all?: true };

export async function add({ folders, list, mayLie, now, here }: Ports, { name, folder, area, by, files, all }: Adding): Promise<Collections> {
  if ((await list.all()).some((one) => one.name === name)) return { said: 'name taken', name };
  if (isKeys(folder)) return { said: 'keys folder', folder };
  if (!await mayLie(folder, area)) return { said: 'folder elsewhere', folder };
  const found = await folders.list(folder, all === true);
  if (!found) return { said: 'no folder', folder };
  const its = found.files.filter(({ path }) => !staysOut(path));
  const bytes = its.reduce((so, one) => so + one.size, 0);
  if ((its.length > MOST_FILES || bytes > MOST_BYTES) && files !== its.length) return { said: 'how many', files: its.length, bytes };
  const out = { files: 0, bytes, byText: 0, byName: 0, over: [] as string[], keys: [] as string[] };
  let elsewhere = 0;
  for (const { path, size } of found.files) {
    const got = await folders.read(folder, path, size > LARGEST_FILE ? 0 : LONGEST_TEXT);
    const isKey = got !== undefined && keptOf(`${folder}/${path}`, got) === undefined;
    if (isKey) out.keys.push(path);
    if (isKey || staysOut(path)) continue;
    if (!await mayLie(dirname(`${folder}/${path}`), area)) elsewhere += 1;
    else {
      out.files += 1;
      if (size > LARGEST_FILE) out.over.push(path);
      else if (got?.bytes && textIn(got.bytes) !== undefined) out.byText += 1;
      else out.byName += 1;
    }
  }
  await list.save({ id: idFor(name, now), name, area, folder, by, at: now, proposed: true, ...all ? { isAll: true as const } : {} });
  return { said: 'proposed', name, area, on: here, ...out, elsewhere };
}

/** What waits for the person's yes, or only the one of this name. */
export async function proposals(list: CollectionList, told: (folder: string) => string, name?: string): Promise<Collections> {
  const all = (await list.all()).filter((one) => one.proposed && (name === undefined || one.name === name));
  if (name !== undefined && !all.length) return { said: 'no such proposal', name };
  return { said: 'proposals', all: all.map((one) => ({ name: one.name, area: one.area, folder: told(one.folder), by: one.by, at: one.at })) };
}

export async function yes(list: CollectionList, name: string): Promise<Collections> {
  const one = (await list.all()).find((its) => its.proposed && its.name === name);
  if (!one) return { said: 'no such proposal', name };
  const { proposed: _, ...its } = one;
  await list.save(its);
  return { said: 'added', name, area: one.area };
}

/** `areas`: those of whoever asks, and no other collection is there for them. */
const find = async (list: CollectionList, name: string, areas: string[]) => (await list.all()).find((one) => one.id !== WORKSPACE && one.name === name && areas.includes(one.area));

export async function rename(list: CollectionList, areas: string[], name: string, to: string): Promise<Collections> {
  const one = await find(list, name, areas);
  if (!one) return { said: 'no such collection', name };
  if ((await list.all()).some((other) => other.name === to)) return { said: 'name taken', name: to };
  await list.save({ ...one, name: to });
  return { said: 'renamed', name, to };
}

export async function rest(list: CollectionList, areas: string[], name: string): Promise<Collections> {
  const one = await find(list, name, areas);
  if (!one) return { said: 'no such collection', name };
  await list.save({ ...one, rests: true });
  return { said: 'rests', name };
}

export async function listed(list: CollectionList, areas: string[], told: (folder: string) => string): Promise<Collections> {
  const all = (await list.all()).filter((one) => one.id !== WORKSPACE && areas.includes(one.area));
  const rows = await Promise.all(all.map(async (one: Collection) => ({
    name: one.name, area: one.area, folder: told(one.folder), by: one.by, at: one.at, files: (await list.files(one)).filter(({ gone }) => !gone).length, ...one.rests ? { rests: true as const } : {}, ...one.proposed ? { proposed: true as const } : {},
  })));
  return { said: 'listed', all: rows };
}
