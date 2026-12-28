import { toldAs, type CardFiles, type Cards } from '../../both/areas/offers.ts';
import type { Heard, Moved, StoreLine, TakersNote, Thing, Trouble, Untaken } from '../../both/line/offers.ts';
import type { DiskRoom } from '../../both/room/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import { areaFor, bring, eitherOf, fetchAgain, findFolders, heldFile, look, lookAtT3, roomFor, sendFiles, sumOf, tellFolder, triesFrom, waitsOf, wantedOf, type Copy, type Look, type LookAtT3, type Note, type Seen, type Shelf, type Waiting } from '../bringing/offers.ts';
import type { SourceSessions, SourceT3 } from '../sources/offers.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** So many looks in a row at which somebody held T3 are told. One is no fault. */
const HOUR = 60;
/** The folders in one beat, in signs. All of a beat may have 64 KiB, and a sign may need three bytes. */
const MOST_OF_FOLDERS = 16 * 1024;
/** No day behind this one is told. Some have their program keep everything for a number of days that no calendar has. */
const LAST_DAY = Date.parse('9999-12-31');

/** `homes` are the names of the person's home folder. */
type Ports = { clock: Clock; here: string; homes: string[]; cards: CardFiles; sessions: SourceSessions; t3: SourceT3; waiting: Waiting; note: Note; room: DiskRoom; line: StoreLine; floor: number };

/** The same for the same cards, in whatever order the disk lists them. */
export const sumOfCards = ({ cards, unread }: Cards) => sumOf(Buffer.from([...cards, ...unread].map((one) => JSON.stringify(one)).toSorted().join('\n')));

/** The taker: what it does in each minute. */
export async function makeTaker({ clock, here, homes, cards, sessions, t3, waiting, note, room, line, floor }: Ports) {
  const { copies, conversations, aside } = await waiting.all();
  const numbered = (files: boolean) => new Map(copies.filter(({ source }) => (source === 'file') === files).map((one) => [one.number, one]));
  const shelf: Shelf = { copies: numbered(false), files: numbered(true), fresh: new Set(), conversations };
  for (const one of shelf.copies.values()) tellFolder(shelf, one);
  const tries = triesFrom(shelf.copies.values(), clock.now());
  let held = 0;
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

  const newestRest = ({ rest }: LookAtT3) => rest && !(last?.rest && last.rest.at > rest.at) ? rest : last?.rest;

  const troubleOf = async ({ behind, unread, lost, missing }: Look, ofT3: LookAtT3, deletes: boolean): Promise<Trouble> => {
    const now = await seen();
    const [nobodys, unsure] = [new Map<string, number>(), new Map<string, number>()];
    let noFolder = 0;
    const moved: Moved[] = [];
    const folderOf = (id: string) => toldAs(shelf.conversations.get(id)?.folder ?? '', homes);
    for (const copy of new Map([...shelf.copies.values()].filter(waitsOf).map((one) => [one.conversation, one])).values()) {
      const whose = await areaFor(now, here, shelf, copy);
      if (whose === 'no folder') noFolder += 1;
      if (whose === 'moved' && copy.between && (copy.left.some(({ why }) => why === 'unsure') || !(await eitherOf(now, here, shelf, copy)).length)) {
        const { from, to, since, until } = copy.between;
        moved.push({ conversation: copy.place, from: folderOf(from), to: folderOf(to), since, until });
      }
      if (whose !== 'nobody' && whose !== 'unsure') continue;
      const folder = folderOf(copy.conversation);
      const told = whose === 'nobody' ? nobodys : unsure;
      told.set(folder, (told.get(folder) ?? 0) + 1);
    }
    let signs = 0;
    const fitting = <T>(all: T[]) => all.filter((one) => (signs += JSON.stringify(one).length) < MOST_OF_FOLDERS);
    const untaken = (told: Map<string, number>): Untaken[] => fitting([...told].toSorted((a, b) => b[1] - a[1]).map(([folder, conversations]) => ({ folder, conversations })));
    const tooLong = [...shelf.copies.values()].reduce((so, { left, long = [] }) => so + long.length + left.filter(({ why }) => why === 'too-long').length, 0);
    const { not } = ofT3;
    const threads = fitting(moved);
    const trouble: Trouble = {
      ofNoArea: untaken(nobodys), unsure: untaken(unsure), noFolder, missing: [...not === 'missing' ? ['t3'] : [], ...missing ? ['claude-code'] : []], tooLong, unread: unread + lost + ofT3.lost + aside,
      ...not === 'changed' || not === 'unreadable' || not === 'busy' && held >= HOUR ? { t3: { why: not, ...last?.t3 ? { since: last.t3 } : {} } } : {},
      ...threads.length ? { moved: threads } : {},
      ...newestRest(ofT3)?.named === false ? { cuts: true } : {},
      ...deletes ? { deletes } : {},
    };
    if (!behind.length && !ofT3.behind) return trouble;
    const oldest = behind.reduce((so, { changed }) => Math.min(so, Date.parse(changed)), Infinity);
    // T3 names no day before which it keeps a thread, so from now on one may be gone.
    const gone = ofT3.behind ? 0 : Math.min(oldest + await sessions.keeps() * DAY, LAST_DAY);
    return { ...trouble, lostFrom: new Date(Math.max(Date.parse(clock.now()), gone)).toISOString().slice(0, 10) };
  };

  /** What still has something to send and may, the one that grew last first. Of one file the older copy goes before the newer. */
  const inOrder = async () => {
    const now = await seen();
    const open: Copy[] = [];
    for (const one of shelf.copies.values()) {
      if (one.damaged || !waitsOf(one)) continue;
      const whose = await areaFor(now, here, shelf, one);
      if (typeof whose !== 'string' || whose === 'moved') open.push(one);
    }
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
    let late = false;
    const enough = clock.later(MINUTE, () => { late = true; });
    let listing: ReturnType<SourceSessions['files']> | undefined;
    const files = () => listing ??= sessions.files();
    const threads = await t3.threads();
    const stands = new Set(typeof threads === 'string' ? [] : threads.flatMap(({ id, gone }) => gone ? [] : [id]));
    const isThere = async ({ source, place, path, file }: Copy) => file ? typeof await t3.file(file, 0, 0) !== 'string' : source === 't3' ? stands.has(place) : (await files()).files.some((one) => one.path === path);
    const space = roomFor({ waiting, room, floor }, shelf, isThere);
    const ofT3 = await lookAtT3({ t3, waiting, room: space, now: tries.now, before: last?.t3, isOver: () => late }, shelf, threads);
    enough();
    held = ofT3.not === 'busy' ? held + 1 : 0;
    const known = async () => {
      const ids = await t3.conversations();
      return typeof ids === 'string' ? undefined : ids;
    };
    const found = await look({ sessions, waiting, room: space, files, known }, shelf);
    await findFolders(waiting, shelf, looked);
    const seenAt = ofT3.not || ofT3.more || ofT3.behind ? last?.t3 : tries.now;
    const deletes = await t3.deletes();
    const trouble = await troubleOf(found, ofT3, deletes);
    const beat = () => line.beat(clock.now(), trouble);
    /** The line may have broken since the beat, and a new one hears a beat first. */
    const afterABeat = async (say: () => Promise<Heard>) => {
      const heard = await say();
      if (heard.said !== 'beat-first') return heard;
      const again = await beat();
      return again.said === 'heard' ? say() : again;
    };
    const send = (things: Thing[]) => afterABeat(() => line.bring(things));

    let over = false;
    const stop = clock.later(MINUTE, () => { over = true; });
    const { said } = await beat();
    let takes = said === 'heard';
    const bringAll = async (number: number) => {
      let how = 'on';
      while (how === 'on' && !over) how = await bring({ seen, here, waiting, send }, shelf, tries, shelf.copies.get(number)!);
      takes = how !== 'stop';
    };
    for (const number of takes ? await inOrder() : []) {
      await bringAll(number);
      if (!takes || over) break;
    }
    // Words first, for a file may take many minutes.
    const again = (file: { of: string; sum: string }) => fetchAgain({ t3, waiting, room: space }, shelf, file);
    for (const [key, { number }] of takes ? [...tries.files] : []) {
      if (over) break;
      const how = await sendFiles({ waiting, say: (part) => afterABeat(() => line.file(part)), isOver: () => over, again }, shelf, tries, key);
      takes = how !== 'stop';
      if (how === 'sent') await bringAll(number);
      if (!takes) break;
    }
    stop();

    const now = clock.now();
    const rest = newestRest(ofT3);
    last = { heard: said, since: last?.heard === said ? last.since : now, cards: settled ?? '', ...seenAt === undefined ? {} : { t3: seenAt }, ...rest ? { rest } : {} };
    const isAlone = ({ source, over, place, path }: Copy) => source === 't3' ? ofT3.threads !== undefined && ofT3.threads.get(place)?.gone !== false : over || found.there?.has(path) === false;
    const waits = (some: Copy[]) => some.reduce((so, one) => so + waitsOf(one), 0);
    const all = [...shelf.copies.values()];
    let [inFiles, aloneInFiles] = [0, 0];
    for (const held of [...wantedOf(shelf)].map((sum) => heldFile(shelf, sum))) {
      inFiles += held?.read ?? 0;
      if (held && !await isThere(held)) aloneInFiles += held.read;
    }
    const says: TakersNote = { at: now, ...last, waits: waits(all) + inFiles, alone: waits(all.filter(isAlone)) + aloneInFiles, free: await room.free(), floor, trouble: await troubleOf(found, ofT3, deletes) };
    await note.write(says);
    return takes && over || ofT3.more;
  };
  return { round };
}

/** Round after round, each a minute after the one before, or at once when there is more to bring. `fails` hears of a fault that nobody expected. */
export function keepLooking({ round }: { round(): Promise<boolean> }, clock: Clock, fails: (error: unknown) => void) {
  const next = () => { round().then((more) => { if (more) next(); else clock.later(MINUTE, next); }, fails); };
  next();
}
