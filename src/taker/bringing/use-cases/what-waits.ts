import { dirname } from 'node:path';
import { clientsAt, toldAs, type Repositories } from '../../../both/areas/offers.ts';
import { lineOf, tellsOf, type Who } from '../../../both/conversations/offers.ts';
import type { Settled, Settles, Waits, WhatWaits } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { waitsOf, wordKey, type Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { pathIn } from './fetch.ts';
import type { Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';
import { areaFor, claimsOn, claimsOnFile, clientsOf, folderOfFile, isFileGone, isGone, mayGoAlong, staysMoved, type IsTaken, type Seen } from './whose-is-it.ts';

/** The first words stand near the beginning. So much of a conversation is looked through for them, in bytes, and no more than so many signs of them are told. */
const NEAR = 1024 * 1024;
const MOST = 300;
/** The lines of Claude Code do not say that the person wrote them, only that these did not. */
const isAnother = (who: Who) => who === 'an agent' || who === 'a program' ? who : undefined;
/** Of what was told: of which kind it is, and for which files a word of it is noted, when it is not for the conversation. */
type Shown = { source: string; its: Waits; files: string[] };
type Ports = { clock: Clock; waiting: Waiting; repositories: Repositories; seen(): Promise<Seen>; here: string; homes: string[]; isTaken: IsTaken };
type First = Pick<Waits, 'at' | 'program' | 'words' | 'by'>;

/** How a conversation begins: its first moment, the program in which it goes on, and the first words of the person, or of an agent or a program when it has no others. */
async function beginningOf(waiting: Waiting, copies: Copy[]): Promise<First> {
  const [t3, beside] = [copies[0]!.source === 't3', { ...waiting, read: waiting.readBeside }];
  let [at, program, words]: (string | undefined)[] = [];
  let others: Pick<First, 'words' | 'by'> | undefined;
  for (const copy of copies) {
    let looked = 0;
    for await (const lines of linesOf(beside, copy, copy.kept)) {
      if (lines === 'damaged') break;
      for (const { text = '', next } of lines) {
        looked = next - copy.kept;
        const said = tellsOf(copy.source, text).said;
        if (said !== undefined && !(at !== undefined && at <= said)) at = said;
        const line = lineOf(copy.source, text);
        program ??= line?.holds.program;
        for (const one of line?.said ?? []) {
          const [its, by] = [one.text.trim().slice(0, MOST), isAnother(one.who)];
          if (its && !by) words ??= its;
          else if (its && by) others ??= { words: its, by };
        }
      }
      if (looked >= NEAR || words !== undefined && (!t3 || program !== undefined)) break;
    }
  }
  return { ...at === undefined ? {} : { at }, program: t3 ? program ?? 'T3 Code' : 'Claude Code', ...words === undefined ? others ?? { words: '' } : { words } };
}

/**
 * What waits on this computer because nobody knows whose it is, and what the person says of it. Only what was shown since the start of
 * the taker can be settled, and only as long as nothing about it has changed. Only one folder at a time goes into an area: beside a person's
 * own words a client's may lie in the next one. And one that a client's card names goes to that client alone, and one that two cards claim to one of the two.
 */
export function makeWaits({ clock, waiting, repositories, seen, here, homes, isTaken }: Ports, shelf: Shelf) {
  const shown = new Map<string, Shown>();
  /** Nothing changes how a conversation began, and reading it takes time. */
  const begins = new Map<string, First>();

  /** All that waits now, by its ids, or nothing when nobody can tell yet. */
  const lookAt = async () => {
    const now = await seen();
    if (!now.stand) return undefined;
    const unanswered = { ...shelf, words: new Map() };
    const stands = new Map<string, Promise<boolean>>();
    const isThere = (folder: string) => {
      const known = stands.get(folder) ?? repositories.of(folder).then((found) => found !== 'gone');
      stands.set(folder, known);
      return known;
    };
    const placeOf = async (folder: string) => {
      let place = dirname(folder);
      while (place !== dirname(place) && !await isThere(place)) place = dirname(place);
      return place;
    };
    const all = new Map<string, Shown>();
    let moved = 0;
    const tell = async (copies: Copy[], about: Pick<Waits, 'why' | 'of' | 'file' | 'clients' | 'claims'>, folder?: string, files: string[] = []) => {
      const { conversation, source } = copies[0]!;
      const id = wordKey(conversation, ...files);
      const first = begins.get(conversation) ?? await beginningOf(waiting, copies);
      if (first.words) begins.set(conversation, first);
      const told = folder === undefined ? {} : { folder: toldAs(folder, homes), place: toldAs(await placeOf(folder), homes) };
      const left = shelf.words.get(id);
      all.set(id, { source, its: { id, conversation, ...first, ...told, ...about, ...left ? { left: left.at } : {} }, files });
    };
    for (const [conversation, copies] of Map.groupBy([...shelf.copies.values()].toSorted((a, b) => a.number - b.number), (one) => one.conversation)) {
      const its = copies.filter(waitsOf);
      const last = its.at(-1);
      if (!last) continue;
      const { folder } = shelf.conversations.get(conversation) ?? {};
      const said = await areaFor(now, here, shelf, last);
      const whose = said === 'stays' ? await areaFor(now, here, unanswered, last) : said;
      const why = whose === 'no folder' ? 'no-folder' : whose === 'nobody' ? 'no-area' : whose === 'two cards' ? 'claimed'
        : whose === 'unsure' ? await isGone(now, folder ?? '') ? 'gone' : 'unsure' : undefined;
      const clients = typeof whose === 'object' ? now.cards.cards.filter(({ name, isOwn }) => name === whose.area && !isOwn).map(({ name }) => name)
        : why === 'claimed' || folder === undefined ? [] : clientsAt(now.cards, await now.namesOf(folder));
      // Of two cards that claim it, the person says which one is right.
      const claims = why === 'claimed' && folder !== undefined ? await claimsOn(now, here, folder) : [];
      if (why || said === 'stays') await tell(copies, { ...why ? { why } : {}, ...clients.length ? { clients } : {}, ...claims.length ? { claims } : {} }, folder);
      else if (whose === 'moved' && await staysMoved(now, here, shelf, last)) moved += 1;
      if (typeof said !== 'object' || !isTaken(said.area, last.source)) continue;
      const unknown = new Set<string>();
      for (const { why, file } of its.flatMap(({ left }) => left)) {
        if (why === 'place' && file !== undefined && await mayGoAlong(now, here, shelf, conversation, file, said.area) === 'unknown') unknown.add(file);
      }
      // One file that several rows name stands there once.
      for (const [path, files] of Map.groupBy(unknown, pathIn)) {
        const ofAll = async (areas: (file: string) => Promise<string[]>) => [...new Set((await Promise.all(files.map(areas))).flat())];
        const [gone, claims] = [await Promise.all(files.map((file) => isFileGone(now, shelf, file))), await ofAll((file) => claimsOnFile(now, here, shelf, file))];
        const clients = claims.length ? [] : await ofAll((file) => clientsOf(now, shelf, file));
        await tell(copies, { why: claims.length ? 'claimed' : gone.every(Boolean) ? 'gone' : 'unsure', of: said.area, file: toldAs(path, homes), ...clients.length ? { clients } : {}, ...claims.length ? { claims } : {} }, folderOfFile(files[0]!), files);
      }
    }
    return { all, moved };
  };

  const list = async (into: string[], isPart: boolean): Promise<WhatWaits> => {
    const found = await lookAt();
    if (!found) return { isNew: true };
    for (const [id, one] of found.all) shown.set(id, one);
    return { waits: [...found.all.values()].map(({ its }) => its), into, moved: found.moved, ...isPart ? { isPart } : {} };
  };

  const settle = async ({ ids, area }: Settles): Promise<Settled> => {
    const now = await lookAt();
    const all = ids.flatMap((id) => { const one = now?.all.get(id); return one && JSON.stringify(one) === JSON.stringify(shown.get(id)) ? [one] : []; });
    if (!all.length || all.length < ids.length) return 'not shown';
    if (area !== undefined && new Set(all.map(({ its: { id, folder } }) => folder ?? id)).size > 1) return 'many folders';
    if (area !== undefined && all.some(({ its: { clients, claims } }) => clients && !clients.includes(area) || claims && !claims.includes(area))) return "a client's";
    if (area !== undefined && !all.every(({ source }) => isTaken(area, source))) return 'not let';
    const word = { ...area === undefined ? {} : { area }, at: clock.now() };
    const words = new Map(all.flatMap(({ its: { id, conversation }, files }) => files.length ? files.map((file) => [wordKey(conversation, file), word] as const) : [[id, word] as const]));
    if (await waiting.says(words) === 'full') return 'full';
    for (const [id, word] of words) shelf.words.set(id, word);
    return 'noted';
  };
  return { list, settle };
}
