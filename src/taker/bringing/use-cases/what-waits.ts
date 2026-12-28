import { dirname } from 'node:path';
import { toldAs, type Repositories } from '../../../both/areas/offers.ts';
import { lineOf, tellsOf, type Who } from '../../../both/conversations/offers.ts';
import type { Settled, Settles, Waits, WhatWaits } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { waitsOf, wordKey, type Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import type { Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';
import { areaFor, folderOfFile, isFileGone, isGone, mayGoAlong, staysMoved, type IsTaken, type Seen } from './whose-is-it.ts';

/** The first words stand near the beginning. So much of a conversation is looked through for them, in bytes, and no more than so many signs of them are told. */
const NEAR = 1024 * 1024;
const MOST = 300;
/** The lines of Claude Code do not say that the person wrote them, only that these did not. */
const OTHERS = new Set<string>(['an agent', 'a program'] satisfies Who[]);
/** Of a place in the list: what a conversation of this kind may bring, and in which folder it lies. */
type Shown = { source: string; folder?: string };
type Ports = { clock: Clock; waiting: Waiting; repositories: Repositories; seen(): Promise<Seen>; here: string; homes: string[]; isTaken: IsTaken };
type First = Pick<Waits, 'at' | 'program' | 'words'>;

/** How a conversation begins: its first moment, the program in which it goes on, and the first words of the person, or of an agent or a program when it has no others. */
async function beginningOf(waiting: Waiting, copies: Copy[]): Promise<First> {
  const [t3, beside] = [copies[0]!.source === 't3', { ...waiting, read: waiting.readBeside }];
  let [at, program, others, words]: (string | undefined)[] = [];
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
          const its = one.text.trim().slice(0, MOST);
          if (its && !OTHERS.has(one.who)) words ??= its;
          else if (its) others ??= its;
        }
      }
      if (looked >= NEAR || words !== undefined && (!t3 || program !== undefined)) break;
    }
  }
  return { ...at === undefined ? {} : { at }, program: t3 ? program ?? 'T3 Code' : 'Claude Code', words: words ?? others ?? '' };
}

/**
 * What waits on this computer because nobody knows whose it is, and what the person says of it. Only what was shown since the start of
 * the taker can be settled, and only one folder at a time goes into an area: beside a person's own words a client's may lie in the next one.
 */
export function makeWaits({ clock, waiting, repositories, seen, here, homes, isTaken }: Ports, shelf: Shelf) {
  const shown = new Map<string, Shown>();
  /** Nothing changes how a conversation began, and reading it takes time. */
  const begins = new Map<string, First>();

  const list = async (into: string[], isPart: boolean): Promise<WhatWaits> => {
    const now = await seen();
    if (!now.stand) return { isNew: true };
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
    const waits: Waits[] = [];
    let moved = 0;
    const tell = async (copies: Copy[], about: Pick<Waits, 'why' | 'of'>, folder?: string) => {
      const { conversation, source } = copies[0]!;
      const id = wordKey(conversation, about.of === undefined ? undefined : folder);
      const first = begins.get(conversation) ?? await beginningOf(waiting, copies);
      if (first.words) begins.set(conversation, first);
      const told = folder === undefined ? {} : { folder: toldAs(folder, homes), place: toldAs(await placeOf(folder), homes) };
      const left = shelf.words.get(id);
      shown.set(id, { source, ...told.folder === undefined ? {} : { folder: told.folder } });
      waits.push({ id, conversation, ...first, ...told, ...about, ...left ? { left: left.at } : {} });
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
      if (why || said === 'stays') await tell(copies, why ? { why } : {}, folder);
      else if (whose === 'moved' && await staysMoved(now, here, shelf, last)) moved += 1;
      if (typeof said !== 'object' || !isTaken(said.area, last.source)) continue;
      const unknown = [];
      for (const { why, file } of its.flatMap(({ left }) => left)) {
        if (why === 'place' && file !== undefined && await mayGoAlong(now, here, shelf, conversation, file, said.area) === 'unknown') unknown.push(file);
      }
      for (const [folder, files] of Map.groupBy(unknown, folderOfFile)) {
        const gone = await Promise.all(files.map((file) => isFileGone(now, shelf, file)));
        await tell(copies, { why: gone.every(Boolean) ? 'gone' : 'unsure', of: said.area }, folder);
      }
    }
    return { waits, into, moved, ...isPart ? { isPart } : {} };
  };

  const settle = async ({ ids, area }: Settles): Promise<Settled> => {
    const its = ids.flatMap((id) => { const one = shown.get(id); return one ? [{ id, ...one }] : []; });
    if (!its.length || its.length < ids.length) return 'not shown';
    if (area !== undefined && new Set(its.map(({ id, folder }) => folder ?? id)).size > 1) return 'many folders';
    if (area !== undefined && !its.every(({ source }) => isTaken(area, source))) return 'not let';
    const words = new Map(ids.map((id) => [id, { ...area === undefined ? {} : { area }, at: clock.now() }]));
    if (await waiting.says(words) === 'full') return 'full';
    for (const [id, word] of words) shelf.words.set(id, word);
    return 'noted';
  };
  return { list, settle };
}
