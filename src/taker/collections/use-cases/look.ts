import { dirname } from 'node:path';
import type { Heard, Thing } from '../../../both/line/offers.ts';
import { keptOf, LARGEST_FILE, LONGEST_TEXT, placeOf, sourceOf, staysOut, sumOfText, WORKSPACE, type Collection, type Filed } from '../domain/files.ts';
import type { CollectionList } from '../ports/collection-list.ts';
import type { Listed, SourceFolders } from '../ports/source-folders.ts';

/** A folder is looked through again after so long. */
const HOUR = 60 * 60_000;

/** Whether what lies in this folder may go into the area, as the cards say. */
export type MayLie = (folder: string, area: string) => Promise<boolean>;
type Ports = { folders: SourceFolders; list: CollectionList; mayLie: MayLie; now: string };

/** Looks through a folder, and reads the files that changed. A folder that cannot be opened changes nothing. */
export async function scan({ folders, list, mayLie, now }: Ports, one: Collection, isOver: () => boolean) {
  const found = await folders.list(one.folder, one.isAll === true);
  if (!found) return;
  const known = new Map((await list.files(one)).map((file) => [file.path, file]));
  const may = new Map<string, boolean>();
  const lies = async (path: string) => {
    const folder = dirname(`${one.folder}/${path}`);
    const said = may.get(folder) ?? await mayLie(folder, one.area);
    may.set(folder, said);
    return said;
  };
  const here = new Set<string>();
  const added = new Set<string>();
  const read = async ({ path, size, changed }: Listed) => {
    const before = known.get(path);
    if (before && !before.gone && before.size === size && before.changed === changed) return;
    const got = await folders.read(one.folder, path, size > LARGEST_FILE ? 0 : LONGEST_TEXT);
    if (!got) return;
    const text = keptOf(path, got);
    // What holds a key now stays as it was in the archive.
    if (text === undefined) return;
    const sum = sumOfText(text);
    added.add(sum);
    await list.note(one, { path, size, changed, sum, ...before?.sent === undefined ? {} : { sent: before.gone ? '' : before.sent } }, text);
  };
  for (const file of found) {
    if (staysOut(file.path) || !await lies(file.path)) {
      // It is still there and may not go any more, so what was read of it goes nowhere.
      if (known.delete(file.path)) await list.forget(one, file.path);
      continue;
    }
    here.add(file.path);
    if (isOver()) return;
    await read(file);
  }
  for (const file of known.values()) {
    if (here.has(file.path) || file.gone) continue;
    // One that moved goes on under its new name, and one that never went in is forgotten.
    if (added.has(file.sum) || file.sent === undefined) await list.forget(one, file.path);
    else await list.note(one, { ...file, gone: now });
  }
  await list.save({ ...one, looked: now });
}

export const isDue = ({ looked, rests }: Collection, now: string) => !rests && (looked === undefined || Date.parse(now) - Date.parse(looked) >= HOUR || looked > now);

const markOf = ({ sum, gone }: Filed) => gone ? `gone/${gone}` : sum;

/** Sends what the archive has not got yet. `stop`: the store takes no more in this look. */
export async function send({ list, send: say, isOver }: { list: CollectionList; send(things: Thing[]): Promise<Heard>; isOver(): boolean }, one: Collection, most: number) {
  const source = sourceOf(one);
  const waiting = (await list.files(one)).filter((file) => file.sent !== markOf(file));
  const outcome = { waits: 0, stop: false };
  while (waiting.length) {
    if (isOver()) return { ...outcome, waits: outcome.waits + waiting.length };
    const group: { file: Filed; thing: Thing }[] = [];
    let size = 0;
    while (waiting.length && group.length < most) {
      const file = waiting[0]!;
      const text = await list.text(one, file.path) ?? '';
      if (group.length && size + text.length > LONGEST_TEXT / 4) break;
      waiting.shift();
      size += text.length;
      group.push({ file, thing: { area: one.area, source, place: placeOf(one), id: file.path, version: markOf(file), said: file.changed, ...one.id === WORKSPACE ? {} : { project: one.name }, text } });
    }
    const heard = await say(group.map(({ thing }) => thing));
    if (heard.said !== 'taken') {
      const stop = heard.said !== 'failed' && heard.said !== 'too-long' && heard.said !== 'no-message';
      outcome.waits += group.length;
      if (stop) return { waits: outcome.waits + waiting.length, stop };
      continue;
    }
    for (const [n, { said }] of heard.things.entries()) {
      if (said === 'here' || said === 'unreadable') await list.note(one, { ...group[n]!.file, sent: markOf(group[n]!.file) });
      else outcome.waits += 1;
    }
  }
  return outcome;
}

/** The archive went back to a copy or another one is here, so everything goes to it once more. */
export async function sendAgain(list: CollectionList) {
  for (const one of await list.all()) for (const { sent, ...file } of await list.files(one)) if (sent !== undefined) await list.note(one, { ...file, sent: '' });
}
