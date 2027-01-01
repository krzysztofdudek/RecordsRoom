import { filesOf, tellsOf } from '../../../both/conversations/offers.ts';
import type { FileOf } from '../../../both/line/offers.ts';
import type { SourceT3 } from '../../sources/offers.ts';
import { unsent, type Copy } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { fetchFile, nameOfFile, type FetchPorts } from './fetch.ts';
import { giveUp, keep, type Room, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';

/** This computer brings to a store that has nothing of what was brought before: to `another` one, or to the same after it went back. False when the disk had no room to note that of each copy. Then it holds for this run, and has to be done once more at the next start. */
export async function turnTo(waiting: Waiting, shelf: Shelf, another: boolean) {
  let isNoted = true;
  // The person let them go to the agents of that archive, and not of this one.
  const given = another ? [...shelf.words].flatMap(([id, { area }]) => area === undefined ? [] : [id]) : [];
  if (given.length && await waiting.says(new Map(given.map((id) => [id, undefined]))) === 'full') isNoted = false;
  for (const id of given) shelf.words.delete(id);
  // What was about to be let go was counted for the store as it stood.
  if (await waiting.batched(undefined) === 'full') isNoted = false;
  for (const [id, about] of another ? shelf.conversations : []) {
    if (about.area === undefined || about.earlier) continue;
    const next = { ...about, earlier: true as const };
    shelf.conversations.set(id, next);
    if (await waiting.knows(id, next) === 'full') isNoted = false;
  }
  for (const copy of [...shelf.copies.values()]) {
    let lacks = 0;
    if (copy.kept && !copy.damaged) {
      lacks = copy.lines;
      for await (const lines of linesOf(waiting, copy, copy.kept)) if (lines !== 'damaged') lacks -= lines.filter(({ from, length, next }) => next > from + length).length;
    }
    const next = unsent(copy, lacks, !another && copy.kept <= (copy.safe ?? 0));
    if (next === copy || await keep(waiting, shelf, next) !== 'full') continue;
    shelf.copies.set(copy.number, next);
    isNoted = false;
  }
  return isNoted;
}

type Ports = FetchPorts & { isOver(): boolean };
/** Looks up which files the rows of such a copy name, for that was forgotten once the row was in the store before. `later`: not all of them now. */
export async function filesAgain({ t3, waiting, room, layOf, isOver }: Ports, shelf: Shelf, copy: Copy): Promise<'on' | 'later'> {
  const files: NonNullable<Copy['files']> = [];
  let sessions: string[] | undefined;
  for await (const lines of linesOf(waiting, copy, copy.next.byte)) {
    if (lines === 'damaged') {
      await giveUp(waiting, shelf, copy);
      return 'later';
    }
    for (const { from, text = '' } of lines) {
      const all: FileOf[] = [];
      for (const file of filesOf(text)) {
        if (isOver()) return 'later';
        if (file.is === 'result' && !sessions) {
          const its = await t3.conversations(copy.place);
          // A T3 that is gone names none any more. Any other may do so in a moment.
          if (typeof its === 'string' && its !== 'missing') return 'later';
          sessions = [...its];
        }
        const got = await fetchFile({ t3, waiting, room, layOf }, shelf, nameOfFile(copy.place, tellsOf('t3', text).id ?? '', file), { ...file, ...file.is === 'result' ? { sessions } : {} });
        if (got === 'full') return 'later';
        all.push(got);
      }
      if (all.length) files.push({ from, all });
    }
  }
  const { again: _, ...about } = copy;
  return await keep(waiting, shelf, { ...about, ...files.length ? { files } : {} }) === 'full' ? 'later' : 'on';
}
