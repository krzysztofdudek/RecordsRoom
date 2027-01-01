import { givenIn, tellsOf, type Tells } from '../../../both/conversations/offers.ts';
import { FINDS_ROOM, isBrought, LONGEST_MESSAGE, type FileOf, type Heard, type Thing } from '../../../both/line/offers.ts';
import { named } from '../../sources/offers.ts';
import { markOf, pending, type Copy, type Left } from '../domain/copy.ts';
import { fits, itemOf, parted, type Item } from '../domain/delivery.ts';
import type { Waiting } from '../ports/waiting.ts';
import { giveUp, keep, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';
import { chosenIn, goesTo, mayGoAlong, type Seen } from './whose-is-it.ts';

/** So many looks take an hour at least. They count the time that passes, and no clock. */
const HOUR = 60;
const MINUTE = 60_000;

/**
 * What the taker remembers of its tries while it runs. `look` is the number of the present one, `now` its moment, and `since` the one at which
 * a line was passed or refused. `rests`: before that look nothing more of a copy is tried, and then one thing alone. `files`: rows that the store takes into this area once it has their files, and `chosen` the names of those that an agent chose.
 */
export type Tries = { look: number; now: string; since: Map<string, number>; rests: Map<number, number>; files: Map<string, { number: number; from: number; area: string; chosen: string[] }> };
type Ports = { seen(): Promise<Seen>; here: string; waiting: Waiting; send(things: Thing[]): Promise<Heard> };
/** `on`: this copy may have more. `nothing`: nothing of it may go now. `stop`: the store takes no more in this look. */
type How = 'on' | 'nothing' | 'stop';

const keyOf = ({ number }: Copy, { from }: Pick<Left, 'from'>) => `${number} ${from}`;

/** The tries of a taker that starts. A command that was held before goes on with its hour. No count goes on while nobody runs, so here alone the clock tells, and one that jumped makes it an hour at most and no time at least. */
export function triesFrom(copies: Iterable<Copy>, now: string): Tries {
  const since = new Map<string, number>();
  for (const copy of copies) {
    for (const one of copy.left.filter(({ why }) => why === 'held')) {
      const passed = Math.floor((Date.parse(now) - Date.parse(one.at ?? '')) / MINUTE);
      if (passed >= 0) since.set(keyOf(copy, one), 1 - Math.min(passed, HOUR));
    }
  }
  return { look: 0, now, since, rests: new Map(), files: new Map() };
}

/** Brings the next delivery of one copy. What may not go yet is noted and passed, so that nothing behind it waits. */
export async function bring({ seen, here, waiting, send }: Ports, shelf: Shelf, { look, now, since, rests, files }: Tries, copy: Copy): Promise<How> {
  const rest = rests.get(copy.number);
  if (rest !== undefined && look < rest) return 'nothing';
  // The cards of this moment: a right that was taken away since the last delivery is gone.
  const cards = await seen();
  // The store may have it from an earlier time, and then it knows where it stands.
  const { area, unsure } = await goesTo(cards, here, shelf, copy);
  if (area === undefined) return 'nothing';
  // Whose a file is, is said once and for good. So nobody says it while a card is on its way.
  if (copy.files?.length && (!cards.stand || cards.cards.unread.length)) return 'nothing';
  const { source, place, project } = copy;
  const isRows = source === 't3';
  // From the first project to the last each thing says itself where it was said.
  const moved = isRows && [...shelf.copies.values()].some((one) => one.place === place && (one.moved || one.conversation !== copy.conversation));
  const others = isRows ? [...shelf.copies.values()].filter((one) => one.place === place && one.conversation !== copy.conversation) : [];
  let isCrossed = false;
  for (const one of others) isCrossed ||= (await goesTo(cards, here, shelf, one)).area !== area;
  /** The row of a thread that came from another area still has the title, or something else, that it was given there. */
  const isGivenThere = (id: string, text: string) => isCrossed && id.startsWith('threads/') && givenIn(text).some((one) => copy.given?.includes(markOf(one)) ?? true);

  const noted = async (next: Copy): Promise<How> => await keep(waiting, shelf, pending(next)) === 'full' ? 'stop' : 'on';
  const damaged = async (): Promise<How> => await giveUp(waiting, shelf, copy) === 'full' ? 'stop' : 'nothing';
  /** The files of a row, and `inDoubt` the first of which nobody knows whether it may go along. What is said of one is said for good, so the row waits. */
  const filesAt = async ({ from, id }: Left, text: string): Promise<{ files?: FileOf[]; inDoubt?: string }> => {
    const its = copy.files?.find((one) => one.from === from);
    if (!its) return {};
    const chosen = chosenIn(place, id, text);
    const all: FileOf[] = [];
    for (const one of its.all) {
      const name = isBrought(one) ? chosen.get(one.of) : undefined;
      const may = name === undefined ? 'yes' : await mayGoAlong(cards, here, shelf, copy.conversation, name, area);
      if (may === 'unknown') return { inDoubt: name! };
      all.push(may === 'yes' ? one : { of: one.of, not: 'elsewhere' });
    }
    return { files: all };
  };
  /** A row of T3 has a command together with its result. */
  const itemAt = (at: Left, text: string, { version = '1', said }: Tells, free = isRows, { files }: { files?: FileOf[] } = {}) => itemOf(at, { area, source, place, id: at.id, version, ...said === undefined ? {} : { said }, ...moved ? { moved } : {}, ...unsure ? { unsure } : {}, ...files ? { files } : {}, ...project === undefined || unsure ? {} : { project }, text }, free);
  /** One that was passed on the way, unless it waits for the sake of a file. */
  const again = async (one: Left): Promise<Item | 'damaged' | { inDoubt: string }> => {
    for await (const lines of linesOf(waiting, { ...copy, read: one.from + one.length, over: true }, one.from)) {
      if (lines === 'damaged') break;
      const text = lines[0]?.text;
      if (text === undefined) continue;
      const { inDoubt, files } = await filesAt(one, text);
      return inDoubt === undefined ? itemAt(one, text, tellsOf(source, text), true, files ? { files } : {}) : { inDoubt };
    }
    return 'damaged';
  };
  const isDue = (one: Left) => {
    if (one.why === 'given' || one.why === 'place') return true;
    const at = since.get(keyOf(copy, one));
    // Nobody will know more of it, but a card may put both areas together.
    if (one.why === 'unsure' && at !== undefined) return !unsure;
    if (at !== undefined) return one.why !== 'too-long' && look - at >= HOUR;
    if (one.why === 'held') since.set(keyOf(copy, one), look);
    // After a start all else is tried once more: a newer release may take what an older one could not.
    return one.why !== 'held' && one.length <= LONGEST_MESSAGE;
  };

  const all: Item[] = [];
  let left = [...copy.left];
  let next = copy.next;
  const isFull = () => rest !== undefined && all.length > 0;
  for (const one of copy.left.filter(isDue)) {
    if (isFull()) break;
    if (one.why === 'place' && await mayGoAlong(cards, here, shelf, copy.conversation, one.file!, area) === 'unknown') continue;
    const item = await again(one);
    if (item === 'damaged') return damaged();
    if ('inDoubt' in item) {
      left = left.map((its) => its === one ? { ...one, why: 'place', file: item.inDoubt } : its);
      continue;
    }
    if (isGivenThere(one.id, item.thing.text)) continue;
    if (!fits(all, [item])) break;
    all.push(item);
  }
  reading: for await (const lines of linesOf(waiting, copy, copy.next.byte)) {
    if (lines === 'damaged') return damaged();
    for (const line of lines) {
      if (isFull()) break reading;
      if (!line.length) {
        next = { ...next, byte: line.next, lines: next.lines + 1 };
        continue;
      }
      const tells = tellsOf(source, line.text ?? '');
      const { id, next: behind } = named(next, tells.id, line.next);
      // Else a delivery that goes again would bring the older text back as the newest.
      if (isRows && all.some((one) => one.id === id)) break reading;
      const at: Left = { from: line.from, length: line.length, id, why: 'refused' };
      if (line.text === undefined) {
        left.push({ ...at, why: 'too-long' });
        since.set(keyOf(copy, at), look);
      } else if (isGivenThere(id, line.text)) {
        left = [...left.filter((one) => one.id !== id), { ...at, why: 'given' }];
      } else {
        const { inDoubt, files } = await filesAt(at, line.text);
        if (inDoubt !== undefined) {
          left = [...left.filter((one) => one.id !== id), { ...at, why: 'place', file: inDoubt }];
          next = behind;
          continue;
        }
        const item = itemAt(at, line.text, tells, isRows, files ? { files } : {});
        const commands: Item[] = [];
        for (const one of left) {
          if (!one.calls?.some((call) => item.results.includes(call)) || all.some(({ from }) => from === one.from)) continue;
          const command = await again(one);
          if (command === 'damaged') return damaged();
          if ('inDoubt' in command) continue;
          commands.push(command);
        }
        if (rest !== undefined && commands[0]) {
          all.push(commands[0]);
          break reading;
        }
        if (!fits(all, [...commands, item])) break reading;
        all.push(...commands, item);
        // Only the newest text of a row counts.
        if (isRows) left = left.filter((one) => one.id !== id);
      }
      next = behind;
    }
  }

  const { go, held } = parted(all);
  const isIn = (some: Pick<Left, 'from'>[]) => ({ from }: Left) => some.some((one) => one.from === from);
  const passed = [...left.filter((one) => !isIn(go)(one)), ...held.map((one) => ({ ...one, at: now }))];
  if (!go.length) return next === copy.next && !left.some((one) => !copy.left.includes(one)) ? 'nothing' : noted({ ...copy, next, left: passed });

  const heard = await send(go.map(({ thing }) => thing));
  const said = heard.said === 'taken' ? heard.things.map((one) => one.said) : go.map(() => heard.said);
  const isAll = (word: string) => said.every((one) => one === word);
  const isSettled = (word: string | undefined) => word === 'here' || word === 'unreadable';
  // It will not be taken however often it is sent. Sent alone, it is known which of them it was.
  const never = isAll('too-long') || isAll('no-message');
  const isPassed = said.some((word) => isSettled(word) || word === 'aside' || word === 'unsure' || word === 'no-file') || go.length === 1 && (never || rest !== undefined && isAll('failed'));
  if (!isPassed) {
    const isLong = go.length === 1 && go[0]!.size > FINDS_ROOM;
    if (never) rests.set(copy.number, look);
    else if (isAll('not-allowed')) rests.set(copy.number, look + HOUR);
    else if (heard.said === 'taken' || heard.said === 'failed' || heard.said === 'later' && isLong) rests.set(copy.number, look + 1);
    if (never) return 'on';
    const isRefused = copy.refused === undefined && (heard.said === 'taken' || ['later', 'failed', 'not-allowed'].includes(heard.said));
    if (isRefused && await keep(waiting, shelf, { ...copy, refused: now }) === 'full') return 'stop';
    return isAll('not-allowed') || heard.said === 'later' && isLong ? 'nothing' : 'stop';
  }

  rests.delete(copy.number);
  const refused = go.flatMap((one, n): Left[] => {
    since.delete(keyOf(copy, one));
    if (isSettled(said[n])) return [];
    const its = heard.said === 'taken' ? heard.things[n]?.area : undefined;
    if (said[n] === 'no-file' && its !== undefined) files.set(keyOf(copy, one), { number: copy.number, from: one.from, area: its, chosen: [...chosenIn(place, one.id, one.thing.text).values()] });
    const before = copy.left.find(({ from, why }) => from === one.from && why === 'refused')?.at;
    // Its files are on their way, and that may take long.
    const at = said[n] === 'no-file' ? before : before ?? copy.refused ?? now;
    // The row before the writer was full. That is over in a moment.
    since.set(keyOf(copy, one), said[n] === 'later' ? look + 1 - HOUR : look);
    return [{ from: one.from, length: one.length, id: one.id, why: said[n] === 'too-long' || said[n] === 'unsure' ? said[n] : 'refused', ...at === undefined ? {} : { at } }];
  });
  const stands = heard.said === 'taken' ? heard.things.flatMap((one) => one.said === 'no-file' ? [] : one.area ?? []).at(-1) : undefined;
  const { earlier, ...about } = shelf.conversations.get(copy.conversation) ?? {};
  if (stands !== undefined && (stands !== about.area || earlier) && !copy.between) {
    if (await waiting.knows(copy.conversation, { ...about, area: stands }) === 'full') return 'stop';
    shelf.conversations.set(copy.conversation, { ...about, area: stands });
  }
  const unheld = Math.min(copy.unheld ?? Infinity, ...go.flatMap((one, n) => said[n] === 'unreadable' ? [one.from] : []));
  const { refused: _, ...taken } = copy;
  return noted({ ...taken, next, left: [...passed, ...refused], ...unheld === Infinity ? {} : { unheld } });
}
