import { toldAs, type CardFiles, type Cards } from '../../both/areas/offers.ts';
import type { StoreLine, TakersNote, Thing, Trouble, Untaken } from '../../both/line/offers.ts';
import type { DiskRoom } from '../../both/room/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import { areaFor, bring, findFolders, look, SOURCE, sumOf, triesFrom, waitsOf, type Copy, type Look, type Note, type Seen, type Shelf, type Waiting } from '../bringing/offers.ts';
import type { SourceSessions } from '../sources/offers.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The folders in one beat, in signs. All of a beat may have 64 KiB, and a sign may need three bytes. */
const MOST_OF_FOLDERS = 16 * 1024;
/** No day behind this one is told. Some have their program keep everything for a number of days that no calendar has. */
const LAST_DAY = Date.parse('9999-12-31');

/** `homes` are the names of the person's home folder. */
type Ports = { clock: Clock; here: string; homes: string[]; cards: CardFiles; sessions: SourceSessions; waiting: Waiting; note: Note; room: DiskRoom; line: StoreLine; floor: number };

/** The same for the same cards, in whatever order the disk lists them. */
export const sumOfCards = ({ cards, unread }: Cards) => sumOf(Buffer.from([...cards, ...unread].map((one) => JSON.stringify(one)).toSorted().join('\n')));

/** The taker: what it does in each minute. */
export async function makeTaker({ clock, here, homes, cards, sessions, waiting, note, room, line, floor }: Ports) {
  const { copies, conversations, aside } = await waiting.all();
  const shelf: Shelf = { copies: new Map(copies.map((one) => [one.number, one])), conversations };
  const tries = triesFrom(copies, clock.now());
  const looked = new Map<number, number>();
  let last = await note.read();
  /** Checksums of the cards: of those that stood for a minute, be it before this start, and of those at the look before, which has to be one of this run. */
  let settled = last?.cards;
  let before: string | undefined;

  const seen = async (): Promise<Seen> => {
    const all = await cards.read();
    const names = new Map<string, Promise<string[]>>();
    const namesOf = (folder: string) => {
      const known = names.get(folder) ?? cards.namesOf(folder);
      names.set(folder, known);
      return known;
    };
    return { cards: all, stand: sumOfCards(all) === settled, namesOf };
  };

  const troubleOf = async ({ files, behind, unread, lost, missing }: Look): Promise<Trouble> => {
    const now = await seen();
    const [nobodys, unsure] = [new Map<string, number>(), new Map<string, number>()];
    let noFolder = 0;
    for (const id of new Set([...shelf.copies.values()].filter(waitsOf).map(({ conversation }) => conversation))) {
      const whose = await areaFor(now, here, shelf, id);
      if (whose === 'no folder') noFolder += 1;
      if (whose !== 'nobody' && whose !== 'unsure') continue;
      const folder = toldAs(shelf.conversations.get(id)?.folder ?? '', homes);
      const told = whose === 'nobody' ? nobodys : unsure;
      told.set(folder, (told.get(folder) ?? 0) + 1);
    }
    let signs = 0;
    const untaken = (told: Map<string, number>): Untaken[] => [...told].toSorted((a, b) => b[1] - a[1]).map(([folder, conversations]) => ({ folder, conversations })).filter((one) => (signs += JSON.stringify(one).length) < MOST_OF_FOLDERS);
    const tooLong = [...shelf.copies.values()].reduce((so, { left }) => so + left.filter(({ why }) => why === 'too-long').length, 0);
    const trouble = { ofNoArea: untaken(nobodys), unsure: untaken(unsure), noFolder, missing: missing ? [SOURCE] : [], tooLong, unread: unread + lost + aside };
    if (!behind.length) return trouble;
    const oldest = behind.reduce((so, { changed }) => Math.min(so, Date.parse(changed)), Infinity);
    const gone = Math.min(oldest + await sessions.keeps() * DAY, LAST_DAY);
    return { ...trouble, lostFrom: new Date(Math.max(Date.parse(clock.now()), gone)).toISOString().slice(0, 10) };
  };

  /** What still has something to send and may, the one that grew last first. Of one file the older copy goes before the newer. */
  const inOrder = async () => {
    const now = await seen();
    const open: Copy[] = [];
    for (const one of shelf.copies.values()) if (!one.damaged && waitsOf(one) && typeof await areaFor(now, here, shelf, one.conversation) !== 'string') open.push(one);
    const ofFile = Map.groupBy(open.toSorted((a, b) => a.number - b.number), ({ path }) => path);
    return new Set(open.toReversed().flatMap(({ path }) => ofFile.get(path)!.map(({ number }) => number)));
  };

  /** Looks, says how it is, and brings for a minute at most. Whether there is more that may go at once. */
  const round = async (): Promise<boolean> => {
    tries.look += 1;
    tries.now = clock.now();
    const sum = sumOfCards(await cards.read());
    settled = sum === (before ?? settled) ? sum : undefined;
    before = sum;
    const found = await look({ sessions, waiting, room, floor }, shelf);
    await findFolders(waiting, shelf, found.files, looked);
    const trouble = await troubleOf(found);
    const beat = () => line.beat(clock.now(), trouble);
    /** The line may have broken since the beat, and a new one hears a beat first. */
    const send = async (things: Thing[]) => {
      const heard = await line.bring(things);
      if (heard.said !== 'beat-first') return heard;
      const again = await beat();
      return again.said === 'heard' ? line.bring(things) : again;
    };

    let over = false;
    const stop = clock.later(MINUTE, () => { over = true; });
    const { said } = await beat();
    let takes = said === 'heard';
    for (const number of takes ? await inOrder() : []) {
      let how = 'on';
      while (how === 'on' && !over) how = await bring({ seen, here, waiting, send }, shelf, tries, shelf.copies.get(number)!);
      takes = how !== 'stop';
      if (!takes || over) break;
    }
    stop();

    const now = clock.now();
    last = { heard: said, since: last?.heard === said ? last.since : now, cards: settled ?? '' };
    const there = new Set(found.files.map(({ path }) => path));
    const waits = (some: Copy[]) => some.reduce((so, one) => so + waitsOf(one), 0);
    const all = [...shelf.copies.values()];
    const says: TakersNote = { at: now, ...last, waits: waits(all), alone: waits(all.filter(({ over, path }) => over || !there.has(path))), free: await room.free(), floor, trouble: await troubleOf(found) };
    await note.write(says);
    return takes && over;
  };
  return { round };
}

/** Round after round, each a minute after the one before, or at once when there is more to bring. `fails` hears of a fault that nobody expected. */
export function keepLooking({ round }: { round(): Promise<boolean> }, clock: Clock, fails: (error: unknown) => void) {
  const next = () => { round().then((more) => { if (more) next(); else clock.later(MINUTE, next); }, fails); };
  next();
}
