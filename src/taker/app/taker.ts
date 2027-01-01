import { bringersOf, clientsAt, clientsOf, mayBring, takersOfRest, toldAs, whose as whoseOf, withGone, type CardFiles, type Cards, type Found, type Repositories, type Staying } from '../../both/areas/offers.ts';
import { OLDER, tellsMore } from '../../both/conversations/offers.ts';
import { collectionsLines, type Collections, type Proposing } from '../../both/answers/offers.ts';
import { MOST_THINGS } from '../../both/line/offers.ts';
import type { Areas, Brought, CollectionsAsked, FilePart, Heard, Moved, NotTaken, Opens, StoreLine, TakersNote, Thing, Trouble, Untaken, WhatWaits } from '../../both/line/offers.ts';
import type { DiskRoom } from '../../both/room/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import { areaFor, bring, eitherOf, fetchAgain, filesAgain, findFolders, folderOfFile, goesTo, heldFile, isFileGone, isGone, layOf, letsGo, look, lookAtT3, makeWaits, mayGoAlong, noteLays, pathIn, proposalFrom, roomFor, sendFiles, stayOf, staysMoved, sumOf, takeAnswers, takeOffered, tellFolder, triesFrom, turnTo, waitingIn, waitsOf, wantedOf, type Copy, type IsTaken, type Look, type LookAtT3, type Note, type Seen, type Shelf, type Waiting } from '../bringing/offers.ts';
import { add, isDue, listed, proposals, rename, yes, rest as restCollection, scan, send as sendCollection, sendAgain, WORKSPACE, type CollectionList, type MayLie, type SourceFolders } from '../collections/offers.ts';
import { HANDED, type SourceFrontDesk, type SourceSessions, type SourceT3, type SourceTools, type Thread, type Tool } from '../sources/offers.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** So many looks in a row at which somebody held T3 are told. One is no fault. */
const HOUR = 60;
/** An older archive is asked only while there are so many bytes more than what stays free beside it: what the store has unpacked of it, and as much again. */
const FOR_OLDER = 4 * 1024 ** 3;
/** The folders in one beat, in signs. All of a beat may have 64 KiB, and a sign may need three bytes. */
const MOST_OF_FOLDERS = 16 * 1024;
/** No day behind this one is told. Some have their program keep everything for a number of days that no calendar has. */
const LAST_DAY = Date.parse('9999-12-31');

/** `homes` are the names of the person's home folder, and `store` tells the store at the other end of the line from any other. `isJoined`: that one is on another computer. */
type Ports = { clock: Clock; here: string; homes: string[]; cards: CardFiles; repositories: Repositories; sessions: SourceSessions; t3: SourceT3; tools: SourceTools; desk: SourceFrontDesk; folders: SourceFolders; collections: CollectionList; waiting: Waiting; note: Note; room: DiskRoom; line: Pick<StoreLine, 'beat' | 'bring' | 'file'>; store: string; isJoined: boolean; floor: number; olderFloor(): number };

/** The same for the same cards, in whatever order the disk lists them. */
export const sumOfCards = ({ cards, unread }: Cards) => sumOf(Buffer.from([...cards, ...unread].map((one) => JSON.stringify(one)).toSorted().join('\n')));

/** The taker: what it does in each minute. */
export async function makeTaker({ clock, here, homes, cards, repositories, sessions, t3, tools, desk, folders, collections, waiting, note, room, line, store, isJoined, floor, olderFloor }: Ports) {
  const { copies, conversations, words, aside } = await waiting.all();
  const numbered = (files: boolean) => new Map(copies.filter(({ source }) => (source === 'file') === files).map((one) => [one.number, one]));
  const shelf: Shelf = { copies: numbered(false), files: numbered(true), fresh: new Set(), conversations, words };
  for (const one of shelf.copies.values()) tellFolder(shelf, one);
  let last = await note.read();
  let noted: string | undefined = store;
  // A note that names no store is from a release that knew only the one of its own computer, or it was lost.
  if (last?.store !== store && (isJoined || last?.store !== undefined)) {
    if (!await turnTo(waiting, shelf, true)) noted = last?.store;
    await sendAgain(collections);
    last = last && { ...last, heard: '', since: '', brought: undefined, upTo: {}, tools: {}, desk: undefined, life: undefined, whose: undefined };
  }
  const safe = letsGo(waiting, shelf);
  let life = last?.life;
  /** The same as in the note, unless what follows from it could not be noted. */
  let notedLife = life;
  const tries = triesFrom(shelf.copies.values(), clock.now());
  let held = last?.busy ?? 0;
  const looked = new Map<number, number>();
  let upTo = { ...last?.upTo };
  let reached = { ...last?.tools };
  let ofDesk = last?.desk;
  /** What of Front Desk went to the store since this start, and what was heard of the desk at the last asking that said something. */
  const sentOfDesk = new Map<string, string>();
  let heardOfDesk: { unread: number; refused?: true; waits?: number } = { unread: 0 };
  /** Of each tool, the look at which what waits there was tried last. */
  const tried = new Map<string, number>();
  /** Under which cards that was, for a card may give what waits an area. */
  const triedUnder = new Map<string, string>();
  /** What the person said of things in the older archive here, and for each tool what of it was heeded since this start. */
  let whose = last?.whose;
  const heeded = new Map<string, string>();
  let proposed = last?.proposed;
  /** The note as it was written last by this run, and the last write of it. */
  let says: TakersNote | undefined;
  let written = Promise.resolve();
  const write = async (next: TakersNote) => {
    says = next;
    const goes = () => note.write(next);
    // The next one goes also when this one failed, and whoever wrote this one hears of that.
    written = written.then(goes, goes);
    await written;
  };
  /** What the last look at the tools found. `unread`: so many of them, or of their files, cannot be read. `isOpen`: one may have more than it was asked for. */
  let ofTools = { unread: 0, isOpen: false };
  /** Checksums of the cards: of those that stood for a minute, be it before this start, and of those at the look before, which has to be one of this run. */
  let settled = last?.cards;
  let before: string | undefined;
  /** What the store lets this computer do, as it said since this start, and what it said last in place of that. */
  let opens: Opens | undefined;
  let refused: Heard | undefined;
  const isTaken: IsTaken = (area, source) => opens?.brings.some((one) => one.area === area && one.kinds.includes(source)) ?? false;

  /** What the cards of clients name, also of those that were taken away. */
  let clients = last?.clients ?? [];

  const seen = async (): Promise<Seen> => {
    const now = await cards.read();
    const all = withGone(now, clients);
    const names = new Map<string, Promise<string[]>>();
    const namesOf = (folder: string) => {
      const known = names.get(folder) ?? cards.namesOf(folder);
      names.set(folder, known);
      return known;
    };
    const roots = new Map<string, Promise<Found>>();
    const isAsked = all.cards.length > 1 || all.cards.some(({ shows }) => shows?.repositories.length);
    const repositoryOf = (folder: string) => {
      const known = roots.get(folder) ?? (isAsked ? repositories.of(folder) : Promise.resolve('unknown' as const));
      roots.set(folder, known);
      return known;
    };
    const takers = takersOfRest(all);
    return { cards: all, ...takers.length === 1 && !all.unread.length ? { rest: takers[0]! } : {}, stand: sumOfCards(now) === settled, isTaken, namesOf, repositoryOf, judged: new Map() };
  };

  /** Asked of the disk also where one card alone needs no answer, for a client's card may come before the file goes. */
  const lies = (path: string) => layOf({ namesOf: cards.namesOf, repositoryOf: repositories.of }, path);
  let areLaysNoted = false;

  /** The last look found more than it could copy, or could not look at all. */
  let isPart = true;

  /** Whether what lies in a folder may go into an area. What a client's card names goes nowhere else. */
  const mayLieIn = (now: Seen): MayLie => async (folder, area, isGone) => {
    const names = await now.namesOf(folder);
    // Of a file that is gone, only a card that names its place still holds it back.
    if (isGone) return clientsAt(now.cards, names).every((one) => one === area);
    const said = whoseOf(now.cards, here, names, await now.repositoryOf(names.at(-1)!));
    return clientsAt(now.cards, names).every((one) => one === area) && (said === 'nobody' || typeof said === 'object' && said.area === area);
  };

  /** The Workspace of each area whose card has this computer bring it goes among the collections, and rests where it does not any more. */
  const keepWorkspaces = async (now: Seen) => {
    const kept = (await collections.all()).filter(({ id }) => id === WORKSPACE);
    const wanted = new Map<string, string>();
    for (const card of now.cards.cards) {
      if (card.isGone || !mayBring(now.cards.cards, here, card.name, 'workspace')) continue;
      const before = kept.find((one) => one.area === card.name && !one.rests);
      // The folder that is looked through already needs no listing to be found.
      if (before && card.shows?.workspace.includes(before.folder)) wanted.set(card.name, before.folder);
      for (const folder of card.shows?.workspace ?? []) {
        if (wanted.has(card.name) || !await folders.list(folder, false)) continue;
        wanted.set(card.name, (await now.namesOf(folder)).at(-1)!);
      }
    }
    for (const one of kept) if (!wanted.has(one.area) && !one.rests) await collections.save({ ...one, rests: true });
    for (const [area, folder] of wanted) {
      const before = kept.find((one) => one.area === area);
      if (before && !before.rests && before.folder === folder) continue;
      await collections.save({ id: WORKSPACE, name: WORKSPACE, area, folder, by: 'the card', at: clock.now() });
    }
  };

  /** Looks through the folders that are due, and sends what the archive has not got. */
  const bringFolders = async (send: (things: Thing[]) => Promise<Heard>, isOver: () => boolean) => {
    const now = await seen();
    // A card that somebody replaces is gone for a moment, and by the others a client's folder may look free.
    if (!now.stand) return true;
    await keepWorkspaces(now);
    for (const one of await collections.all()) {
      if (one.proposed || !isTaken(one.area, one.id === WORKSPACE ? 'workspace' : 'collection') || isOver()) continue;
      if (isDue(one, clock.now())) await scan({ folders, list: collections, mayLie: mayLieIn(now), now: clock.now() }, one, isOver);
      // What rests is not looked at, and what was read of it still goes.
      if ((await sendCollection({ list: collections, send, isOver, mayLie: mayLieIn(now) }, one, MOST_THINGS)).stop) return false;
    }
    return true;
  };

  const newestRest = ({ rest }: LookAtT3) => tellsMore(rest, last?.rest);

  /** The same, with whose each copy is that something is waited for in. */
  const seenWhole = async () => {
    const now = await seen();
    const whose = new Map<Copy, Awaited<ReturnType<typeof areaFor>>>();
    for (const copy of shelf.copies.values()) if (waitsOf(copy) || copy.long?.length) whose.set(copy, await areaFor(now, here, shelf, copy));
    return { ...now, whose };
  };
  type SeenWhole = Awaited<ReturnType<typeof seenWhole>>;

  /** What the store was offered and has not taken, though it may go there: since when, and in which conversation. */
  const refusedIn = ({ whose }: SeenWhole) => [...whose].flatMap(([{ damaged, conversation, source, refused, left }, one]) =>
    damaged || typeof one !== 'object' || !isTaken(one.area, source) ? [] : [refused, ...left.map(({ why, at }) => why === 'refused' ? at : undefined)].flatMap((since) => since === undefined ? [] : [{ conversation, since }]));

  /** What is wrong, as the note says it, and what of it the store hears: of what stays here only the number and why, for the name of a folder may be a client's. */
  const troubleOf = async (now: SeenWhole, { behind, unread, lost, missing }: Look, ofT3: LookAtT3, deletes: boolean): Promise<{ own: Trouble; told: Trouble; notTaken: NotTaken[] }> => {
    const [nobodys, claimed, kept, unsure, gone, notTaken] = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
    const count = (all: Map<string, number>, one: string) => { all.set(one, (all.get(one) ?? 0) + 1); };
    const stays = new Map<Staying['why'], number>();
    const stay = (why: Staying['why']) => { stays.set(why, (stays.get(why) ?? 0) + 1); };
    const moved: Moved[] = [];
    const folderOf = (id: string) => toldAs(shelf.conversations.get(id)?.folder ?? '', homes);
    for (const copy of new Map([...shelf.copies.values()].filter(waitsOf).map((one) => [one.conversation, one])).values()) {
      const whose = now.whose.get(copy);
      if (whose === 'no folder') stay('no-folder');
      else if (whose === 'nobody') {
        count(nobodys, folderOf(copy.conversation));
        stay('no-area');
      } else if (whose === 'moved' && copy.between) {
        if (!await staysMoved(now, here, shelf, copy, opens ? undefined : () => true)) continue;
        const { from, to, since, until } = copy.between;
        moved.push({ conversation: copy.place, from: folderOf(from), to: folderOf(to), since, until });
        stay('moved');
      } else if (whose === 'two cards' || whose === 'unsure') {
        const why = whose === 'two cards' ? 'claimed' : await isGone(now, shelf.conversations.get(copy.conversation)?.folder ?? '') ? 'gone' : 'unsure';
        count({ claimed, unsure, gone }[why], folderOf(copy.conversation));
        stay(why);
      } else if (whose === 'stays') stay('for-good');
      else if (whose === 'not here') {
        count(kept, folderOf(copy.conversation));
        stay('elsewhere');
      } else if (opens && typeof whose === 'object' && !isTaken(whose.area, copy.source)) {
        count(notTaken, whose.area);
        stay('elsewhere');
      }
    }
    let signs = 0;
    const fitting = <T>(all: T[]) => all.filter((one) => (signs += JSON.stringify(one).length) < MOST_OF_FOLDERS);
    const inOrderOf = (told: Map<string, number>) => [...told].toSorted((a, b) => b[1] - a[1]);
    const untaken = (told: Map<string, number>): Untaken[] => fitting(inOrderOf(told).map(([folder, conversations]) => ({ folder, conversations })));
    const tooLong = [...shelf.copies.values()].reduce((so, { left, long = [] }) => so + long.length + left.filter(({ why }) => why === 'too-long').length, 0);
    const { not } = ofT3;
    const unseen = (await collections.all()).filter(({ isPart }) => isPart).length;
    for (const copy of shelf.copies.values()) {
      const whose = now.whose.get(copy);
      if (typeof whose !== 'object' || opens && !isTaken(whose.area, copy.source)) continue;
      const folders = new Map<string, 'gone' | 'unsure'>();
      for (const { why, file } of copy.left) {
        if (why !== 'place' || file === undefined || await mayGoAlong(now, here, shelf, copy.conversation, file, whose.area) !== 'unknown') continue;
        const folder = toldAs(folderOfFile(file), homes);
        if (folders.get(folder) !== 'unsure') folders.set(folder, await isFileGone(now, shelf, file) ? 'gone' : 'unsure');
      }
      for (const [folder, why] of folders) count({ unsure, gone }[why], folder);
      if (folders.size) stay([...folders.values()].includes('unsure') ? 'unsure' : 'gone');
    }
    const areas = [...notTaken].map(([area, conversations]) => ({ area, conversations }));
    const notLet = areas.reduce((so, { area, conversations }) => so + (now.cards.cards.some(({ name, isOwn }) => isOwn && name === area) ? conversations : 0), 0);
    const late = refusedIn(now).filter(({ since }) => Date.parse(tries.now) - Date.parse(since) >= HOUR * MINUTE);
    const [free, taken, doubted, threads, notHere] = [untaken(nobodys), untaken(claimed), untaken(unsure), fitting(moved), untaken(kept)];
    const common: Omit<Trouble, 'ofNoArea' | 'claimed' | 'notHere' | 'unsure' | 'gone' | 'moved'> = {
      noFolder: stays.get('no-folder') ?? 0, missing: [...not === 'missing' ? ['t3'] : [], ...missing ? ['claude-code'] : []], tooLong, unread: unread + lost + ofT3.lost + aside + ofTools.unread + heardOfDesk.unread + unseen,
      ...not === 'changed' || not === 'unreadable' || not === 'busy' && held >= HOUR || not === 'missing' && last?.t3 ? { t3: { why: not, ...last?.t3 ? { since: last.t3 } : {} } } : {},
      ...newestRest(ofT3)?.named === false ? { cuts: true } : {},
      ...deletes ? { deletes } : {},
      ...stays.size ? { stays: [...stays].map(([why, conversations]) => ({ why, conversations })) } : {},
    };
    const lostFolders = gone.size ? { gone: { folders: inOrderOf(gone).slice(0, 3).map(([folder]) => folder), many: gone.size } } : {};
    const both = (more: Pick<Trouble, 'lostFrom'> = {}) => ({
      own: { ...takersOfRest(now.cards).length > 1 ? { twoTakeRest: true as const } : {}, ofNoArea: free, ...taken.length ? { claimed: taken } : {}, ...notHere.length ? { notHere } : {}, unsure: doubted, ...lostFolders, ...common, ...more, ...threads.length ? { moved: threads } : {}, ...notLet ? { notLet } : {}, ...late.length ? { late: { conversations: new Set(late.map(({ conversation }) => conversation)).size, since: late.map(({ since }) => since).toSorted()[0]! } } : {} },
      told: { ofNoArea: [], unsure: [], ...common, ...more },
      notTaken: areas,
    });
    if (!behind.length && !ofT3.behind) return both();
    const oldest = behind.reduce((so, { changed }) => Math.min(so, Date.parse(changed)), Infinity);
    // T3 names no day before which it keeps a thread, so from now on one may be gone.
    const lastDay = ofT3.behind ? 0 : Math.min(oldest + await sessions.keeps() * DAY, LAST_DAY);
    return both({ lostFrom: new Date(Math.max(Date.parse(clock.now()), lastDay)).toISOString().slice(0, 10) });
  };

  /** The areas into which a tool on this computer may hand something. */
  const handedInto = ({ cards: { cards } }: Seen, sources = HANDED) => cards.map(({ name }) => name).filter((name) => sources.some((source) => mayBring(cards, here, name, source)));

  /** The older archives of which an area may still get something. One that lost its file on the way counts by the name of that. */
  const olderFor = ({ cards: { cards } }: Seen, area: string, all: Tool[]) => {
    if (!mayBring(cards, here, area, OLDER)) return [];
    const lost = Object.entries(reached).flatMap(([name, { older }]) => older && !all.some((one) => one.name === name) ? [{ name, older, called: name }] : []);
    return [...all, ...lost].flatMap(({ name, older, called = name }) => older && !reached[name]?.whole ? [called] : []);
  };

  /** How far each area is that this computer brings for. `at`: everything that was there by then has been seen, or nobody can say. */
  const broughtBy = (now: SeenWhole, at: string | undefined, all: Tool[]): Brought[] => {
    const [open, stuck] = [new Set<string>(), new Map<string, number>()];
    let isKnown = at !== undefined;
    const inDoubt = [...now.whose.values()].some((whose) => whose === 'moved' || whose === 'unsure' || whose === 'two cards') || [...shelf.copies.values()].some(({ left }) => left.some(({ why }) => why === 'place')) || Object.values(reached).some(({ older, later }) => !older && later.some(({ area }) => area === undefined));
    for (const [copy, whose] of now.whose) {
      const [unsent, held] = [copy.next.byte < copy.read && !copy.damaged, copy.left.filter(({ why }) => why !== 'held' && why !== 'given' && why !== 'place').length + (copy.long?.length ?? 0)];
      if (!unsent && !held) continue;
      isKnown &&= whose !== 'not yet';
      if (typeof whose === 'string') continue;
      if (unsent) open.add(whose.area);
      if (held) stuck.set(whose.area, (stuck.get(whose.area) ?? 0) + held);
    }
    const wait = Object.values(reached).flatMap(({ later }) => later);
    for (const { area } of wait) if (area !== undefined) stuck.set(area, (stuck.get(area) ?? 0) + 1);
    if (ofTools.isOpen) for (const area of handedInto(now)) open.add(area);
    return now.cards.cards.map(({ name }) => name).filter((name) => bringersOf(now.cards.cards, name).includes(here)).map((area) => {
      // The clock was set back. What was said since has times before this look, and nobody knows how long before.
      if (tries.now < (upTo[area] ?? '')) upTo[area] = new Date(Date.parse(tries.now) - DAY).toISOString();
      if (isKnown && !open.has(area) && at! <= tries.now && at! > (upTo[area] ?? '')) upTo[area] = at!;
      const older = olderFor(now, area, all);
      return { area, ...upTo[area] === undefined ? {} : { upTo: upTo[area] }, waits: stuck.get(area) ?? 0, ...inDoubt ? { inDoubt } : {}, ...older.length ? { older } : {} };
    });
  };

  /** What still has something to send and may, the one that grew last first, and of the threads the one that T3 changed last: a first look copies that one before all others. Of one file the older copy goes before the newer. */
  const inOrder = async (threads: Map<string, Thread> | undefined) => {
    const now = await seen();
    const open: Copy[] = [];
    for (const one of shelf.copies.values()) {
      if (one.damaged || !waitsOf(one)) continue;
      const whose = await areaFor(now, here, shelf, one);
      if (typeof whose === 'string' ? whose === 'moved' : isTaken(whose.area, one.source)) open.push(one);
    }
    const ofFile = Map.groupBy(open.toSorted((a, b) => a.number - b.number), ({ path }) => path);
    const timeOf = ({ place }: Copy) => threads?.get(place)?.time ?? '';
    const ofT3 = open.filter(({ source }) => source === 't3').toSorted((a, b) => timeOf(a) < timeOf(b) ? -1 : timeOf(a) > timeOf(b) ? 1 : 0);
    const all = open.map((one) => one.source === 't3' ? ofT3.shift()! : one);
    return new Set(all.toReversed().flatMap(({ path }) => ofFile.get(path)!.map(({ number }) => number)));
  };

  /** Looks, says how it is, and brings for a minute at most. Whether there is more that may go at once. */
  const round = async (): Promise<boolean> => {
    tries.look += 1;
    tries.now = clock.now();
    const standing = await cards.read();
    const sum = sumOfCards(standing);
    settled = sum === (before ?? settled) ? sum : undefined;
    if (settled !== undefined) clients = clientsOf(standing, clients);
    before = sum;
    let late = false;
    const enough = clock.later(MINUTE, () => { late = true; });
    let listing: ReturnType<SourceSessions['files']> | undefined;
    const files = () => listing ??= sessions.files();
    const threads = await t3.threads();
    const stands = new Set(typeof threads === 'string' ? [] : threads.flatMap(({ id, gone }) => gone ? [] : [id]));
    const isThere = async ({ source, place, path, file }: Copy) => file ? typeof await t3.file(file, 0, 0) !== 'string' : source === 't3' ? stands.has(place) : (await files()).files.some((one) => one.path === path);
    const space = roomFor({ waiting, room, floor }, shelf, isThere);
    if (!areLaysNoted) await noteLays({ waiting, layOf: lies }, shelf);
    areLaysNoted = true;
    const ofT3 = await lookAtT3({ t3, waiting, room: space, layOf: lies, now: tries.now, before: last?.t3, isOver: () => late }, shelf, threads);
    enough();
    held = ofT3.not === 'busy' ? held + 1 : 0;
    const known = async () => {
      const ids = await t3.conversations();
      return typeof ids === 'string' ? undefined : ids;
    };
    const found = await look({ sessions, waiting, room: space, files, known }, shelf);
    await findFolders(waiting, shelf, looked);
    const seenAt = ofT3.not || ofT3.more || ofT3.behind ? last?.t3 : tries.now;
    isPart = found.behind.length > 0 || Boolean(ofT3.more || ofT3.behind || ofT3.not && (ofT3.not !== 'missing' || found.there?.size));
    const deletes = await t3.deletes();
    const seenNow = await seenWhole();
    const { tools: all, unread } = await tools.all();
    // An older archive has more than all others, and goes last. While the disk is short it waits, for it has its things itself.
    const [free, needs] = [await room.free(), olderFloor() + FOR_OLDER];
    const olderGoes = handedInto(seenNow, [OLDER]).length > 0 && free >= needs;
    const olderWaits = !olderGoes && handedInto(seenNow, [OLDER]).length > 0 && all.some(({ older }) => older) ? { free, ...Number.isFinite(needs) ? { needs } : {} } : undefined;
    const asked = [...handedInto(seenNow).length ? all.filter(({ older }) => !older) : [], ...olderGoes ? all.filter(({ older }) => older) : []];
    ofTools = { unread: ofTools.unread, isOpen: asked.some(({ older }) => !older) || unread > 0 };
    const { own: trouble, told } = await troubleOf(seenNow, found, ofT3, deletes);
    // What of T3 is told as trouble holds up no other source. One that is gone may have had words that no look saw.
    const at = found.behind.length ? undefined : trouble.t3 && trouble.t3.why !== 'missing' || ofT3.not === 'missing' && !trouble.t3 ? tries.now : seenAt;
    const brought = broughtBy(seenNow, at, all);
    const beat = async (): Promise<Heard> => {
      const heard = await line.beat(clock.now(), told, brought.filter(({ area }) => opens?.brings.some((one) => one.area === area)), life, Object.values(reached).flatMap(({ marks = [] }) => marks),
        (await collections.all()).flatMap(({ id, name, area, proposed }) => id !== WORKSPACE && !proposed && opens?.brings.some((one) => one.area === area) ? [{ area, id, name }] : []));
      if (heard.said === 'heard' || heard.said === 'clock-off') opens = heard.opens;
      if (heard.said === 'heard' && heard.life !== life) {
        // The archive went back to a copy, and nobody here knows what it still has.
        life = heard.life;
        [upTo, reached, ofDesk] = [{}, {}, undefined];
        sentOfDesk.clear();
        await sendAgain(collections);
        safe.forget();
        if (await turnTo(waiting, shelf, false)) notedLife = life;
      } else await safe.heard(heard.said === 'heard' ? heard.safe : undefined);
      // Somebody took away what an older archive had handed over, so it has to do that once more. What is still there is only counted again.
      const lacks = heard.said === 'heard' && heard.lacks || [];
      if (lacks.length) reached = Object.fromEntries(Object.entries(reached).filter(([, { marks = [] }]) => !marks.some((mark) => lacks.includes(mark))));
      if (heard.said === 'heard') whose = heard.whose;
      const said = heard.said === 'heard' && !opens ? { said: 'store-too-old' } as const : heard;
      refused = opens ? undefined : said;
      return said;
    };
    /** The line may have broken since the beat, and a new one hears a beat first. */
    const afterABeat = async (say: () => Promise<Heard>) => {
      const heard = await say();
      if (heard.said !== 'beat-first') return heard;
      const before = JSON.stringify(opens);
      const again = await beat();
      // What was about to go may not go any more.
      if (again.said === 'heard' && JSON.stringify(opens) !== before) return heard;
      return again.said === 'heard' ? say() : again;
    };
    /** The store took something in this look. */
    let isBrought = false;
    const send = async (things: Thing[]) => {
      const heard = await afterABeat(() => line.bring(things));
      isBrought ||= heard.said === 'taken' && heard.things.some((one) => one.said === 'here');
      return heard;
    };
    const sendPart = async (part: FilePart) => {
      const heard = await afterABeat(() => line.file(part));
      isBrought ||= heard.said === 'parts' && part.bytes !== '' && heard.upTo > part.from;
      return heard;
    };

    let over = false;
    const stop = clock.later(MINUTE, () => { over = true; });
    const { said } = await beat();
    let takes = said === 'heard';
    const bringAll = async (number: number) => {
      const copy = shelf.copies.get(number)!;
      let how: string = copy.again ? await filesAgain({ t3, waiting, room: space, layOf: lies, isOver: () => over }, shelf, copy) : 'on';
      while (how === 'on' && !over) how = await bring({ seen, here, waiting, send }, shelf, tries, shelf.copies.get(number)!);
      takes = how !== 'stop';
    };
    for (const number of takes ? await inOrder(ofT3.threads) : []) {
      await bringAll(number);
      if (!takes || over) break;
    }
    // Words first, for a file may take many minutes.
    const again = (file: { of: string; sum: string }) => fetchAgain({ t3, waiting, room: space, layOf: lies }, shelf, file);
    const mayGo = async (number: number, area: string, chosen: string[]): Promise<'yes' | 'not now' | 'without them'> => {
      const [now, copy] = [await seen(), shelf.copies.get(number)];
      if (!now.stand || !copy || (await goesTo(now, here, shelf, copy)).area !== area) return 'not now';
      for (const name of chosen) if (await mayGoAlong(now, here, shelf, copy.conversation, name, area) !== 'yes') return 'without them';
      return 'yes';
    };
    for (const [key, { number, area, chosen }] of takes ? [...tries.files] : []) {
      if (over) break;
      const may = await mayGo(number, area, chosen);
      if (may === 'not now') continue;
      if (may === 'without them') {
        tries.files.delete(key);
        tries.since.delete(key);
        await bringAll(number);
        if (!takes) break;
        continue;
      }
      const how = await sendFiles({ waiting, mayGo: async () => await mayGo(number, area, chosen) === 'yes', say: sendPart, isOver: () => over, again }, shelf, tries, key);
      takes = how !== 'stop';
      if (how === 'sent') await bringAll(number);
      if (!takes) break;
    }
    if (takes) {
      const taken = await takeAnswers({ now: tries.now, desk, seen, here, send, isOver: () => over, sent: sentOfDesk }, sum, ofDesk);
      [ofDesk, heardOfDesk, takes] = [taken.desk, taken.told ?? heardOfDesk, !taken.stop];
    }
    if (takes) takes = await bringFolders(send, () => over);
    // A card that somebody replaces is gone for a moment, and what names no area would be another's.
    const mayAsk = (await seen()).stand;
    let [broken, open, behind] = [0, false, asked.filter(({ older }) => !older).length];
    for (const tool of takes && mayAsk ? asked : []) {
      const { name, older } = tool;
      const areas = JSON.stringify(whose);
      const again = tries.look - (tried.get(name) ?? -HOUR) >= HOUR || triedUnder.get(name) !== sum || older && areas !== undefined && heeded.get(name) !== areas;
      if (again) tried.set(name, tries.look);
      if (again) triedUnder.set(name, sum);
      const its = reached;
      const taken = await takeOffered({ now: tries.now, tools, seen, here, store, send, say: sendPart, isOver: () => over }, tool, its[name], again, whose);
      if (again && taken.how !== 'over' && taken.how !== 'broken' && taken.how !== 'stop') heeded.set(name, areas ?? '');
      // When the archive went back meanwhile, this counts as nothing.
      if (taken.reached) its[name] = taken.reached;
      takes = taken.how !== 'stop';
      broken += Number(taken.how === 'broken');
      // What it still has says nothing of how far the other sources of an area are.
      open ||= !older && (taken.how !== 'done' || its !== reached);
      behind -= Number(!older && !over);
      if (!takes || over) break;
    }
    if (mayAsk && !behind) ofTools = { unread: unread + broken, isOpen: open || unread > 0 };
    if (!(takes && over)) await tools.end();
    stop();
    // After all that is brought, so that it holds nothing up.
    let asking = true;
    const stopAsking = clock.later(MINUTE, () => { asking = false; });
    await safe.step({
      t3, threads: ofT3.threads, isOver: () => !asking,
      has: takes ? async (file, area, copy, name) => {
        const cards = await seen();
        if (!cards.stand) return 'not now';
        // It stays, and holds up no other file.
        if (!isTaken(area, 't3')) return 'no';
        if (name !== undefined && await mayGoAlong(cards, here, shelf, copy.conversation, name, area) !== 'yes') return 'no';
        const heard = await sendPart({ area, source: 't3', sum: file.place, size: file.read, from: 0, bytes: '' });
        // These the store says of this file and not of the moment, so the next one is asked about.
        if (heard.said !== 'parts') return ['not-allowed', 'failed', 'no-message', 'too-long'].includes(heard.said) ? 'no' : 'not now';
        return heard.upTo === file.read ? 'yes' : 'no';
      } : undefined,
    });
    stopAsking();
    const after = await seenWhole();
    broughtBy(after, at, all);

    const now = clock.now();
    const rest = newestRest(ofT3);
    const isOpen = ([{ next, read, left, long, source }, whose]: [Copy, Awaited<ReturnType<typeof areaFor>>]) =>
      whose === 'not yet' || typeof whose === 'object' && isTaken(whose.area, source) && (next.byte < read || long !== undefined || left.some(({ why }) => ['refused', 'too-long'].includes(why)));
    const hasAll = last?.brought !== undefined && said === 'heard' && at === tries.now && !ofTools.isOpen && ![...after.whose].some(isOpen);
    const took = isBrought || hasAll ? now : last?.brought;
    // Of what was refused before it took something else, that says nothing.
    const stuck = refusedIn(after).map(({ since }) => since).filter((since) => since > (took ?? '')).toSorted()[0];
    last = { heard: said, since: last?.heard === said ? last.since : now, ...took === undefined ? {} : { brought: took }, ...held ? { busy: held } : {}, cards: settled ?? '', ...noted === undefined ? {} : { store: noted }, ...notedLife === undefined ? {} : { life: notedLife }, upTo, ...seenAt === undefined ? {} : { t3: seenAt }, ...rest ? { rest } : {}, ...Object.keys(reached).length ? { tools: reached } : {}, ...ofDesk ? { desk: ofDesk } : {}, ...whose ? { whose } : {}, ...proposed ? { proposed } : {}, ...clients.length ? { clients } : {} };
    const isAlone = ({ source, over, place, path }: Copy) => source === 't3' ? ofT3.threads !== undefined && ofT3.threads.get(place)?.gone !== false : over || found.there?.has(path) === false;
    const waits = (some: Copy[]) => some.reduce((so, one) => so + waitsOf(one) - one.left.reduce((all, { why, length }) => why === 'given' ? all + length : all, 0), 0);
    const copied = [...shelf.copies.values()];
    let [inFiles, aloneInFiles] = [0, 0];
    for (const held of [...wantedOf(shelf)].map((sum) => heldFile(shelf, sum))) {
      inFiles += held?.read ?? 0;
      if (held && !await isThere(held)) aloneInFiles += held.read;
    }
    const { own, notTaken } = await troubleOf(after, found, ofT3, deletes);
    await write({ at: now, ...last, ...stuck === undefined ? {} : { stuck }, waits: waits(copied.filter((one) => after.whose.get(one) !== 'stays')) + inFiles, alone: waits(copied.filter(isAlone)) + aloneInFiles, free: await room.free(), floor, ...notTaken.length ? { notTaken } : {}, ...proposed ? { proposed } : {}, trouble: { ...own, ...olderWaits ? { olderWaits } : {}, ...heardOfDesk.refused || heardOfDesk.waits ? { desk: { ...heardOfDesk.refused ? { refused: true as const } : {}, ...heardOfDesk.waits ? { waits: heardOfDesk.waits } : {} } } : {} } });
    return takes && over || ofT3.more;
  };
  /** Whose a thread is while T3 cannot be read, for it may have gone to another project since. That is the same only where there is one card, no client's was taken away, and the store has none of it in another area. */
  const unread = async (now: Seen, its: Copy[]) => {
    const whose = now.cards.cards.length === 1 ? await areaFor(now, here, shelf, { conversation: '', source: 't3' }) : undefined;
    return typeof whose === 'object' && its.some(({ conversation }) => (shelf.conversations.get(conversation)?.area ?? whose.area) !== whose.area) ? undefined : whose;
  };

  /** In which area the conversation with these names goes on, if anybody can tell, whether its thread works for another one, whether the store lets this computer read it or what it said in place of that, whether the taker is so new that it cannot, since when the store is away, and whether nobody can tell only because T3 cannot be read. A thread that has just begun, or went to another project, stands so in T3 alone. */
  const whoseIs = async (names: string[]): Promise<{ area?: string; mayRead?: boolean; refused?: Heard; isNew?: true; isUnread?: true; away?: string; isHelper?: true }> => {
    // What a card takes as the rest says nothing of what an agent there may read.
    const now = { ...await seen(), rest: undefined };
    const threads = await t3.threads();
    const thread = typeof threads === 'string' ? undefined : threads.find(({ id }) => names.includes(id));
    const its = [...shelf.copies.values()].filter(({ place, conversation }) => names.includes(place) || names.includes(conversation));
    const copy = its.findLast(({ between }) => !between);
    const stay = thread && stayOf(thread);
    // A terminal names no conversation, and has an area when there is only one here.
    const whose = !names.length ? await areaFor(now, here, shelf, { conversation: '', source: 't3' })
      : stay && !shelf.conversations.has(stay) ? await areaFor(now, here, { ...shelf, conversations: new Map([[stay, { folder: thread.folder }]]) }, { conversation: stay, source: 't3' })
      : stay ? await areaFor(now, here, shelf, { conversation: stay, source: 't3' })
      : copy?.source === 't3' ? await unread(now, its) : copy && await areaFor(now, here, shelf, copy);
    // Cards that stood before this start tell whose a conversation is at once.
    const isNew = typeof whose !== 'object' && !now.stand && tries.look < 2;
    const isUnread = typeof whose !== 'object' && typeof threads === 'string' && (threads !== 'missing' || last?.t3 !== undefined) && names.length > 0 && (!copy || copy.source === 't3');
    const isAway = refused?.said === 'away';
    return { ...typeof whose === 'object' ? { area: whose.area, ...opens ? { mayRead: opens.reads.includes(whose.area) } : {}, ...refused && !isAway ? { refused } : {} } : {}, ...isNew ? { isNew } : {}, ...isUnread ? { isUnread } : {}, ...last?.heard === 'away' ? { away: last.since } : {}, ...thread?.isHelper ? { isHelper: true } : {} };
  };
  /** What waits in the older archive here for an area, `isWhole` with its folders and titles, or an agent's proposal for it, which takes the place of the one before. */
  const older = {
    waits: async (isWhole: boolean) => {
      if (!says) return { isNew: true as const };
      const { tools: all } = await tools.all();
      const called = [...new Set([...all.flatMap(({ name, older, called = name }) => older ? [called] : []), ...Object.entries(reached).flatMap(([name, { older }]) => older && !all.some((one) => one.name === name) ? [name] : [])])];
      return waitingIn({ reached, ...whose ? { whose } : {}, ...proposed ? { proposed } : {} }, called, homes, isWhole);
    },
    proposes: async (lines: Proposing[]) => {
      if (!says) return { isNew: true as const };
      const { cards } = (await seen()).cards;
      const now = proposalFrom({ reached, ...whose ? { whose } : {} }, lines, (area) => mayBring(cards, here, area, OLDER) !== null);
      if (!('areas' in now)) return now.said;
      proposed = { at: clock.now(), areas: now.areas };
      await write({ ...says, proposed });
      return now.said;
    },
  };
  /** What somebody wants of the collections here. An agent has the area of its conversation, and the person all. */
  const changeCollections = async (asked: CollectionsAsked): Promise<{ came: 'done' | 'not-done'; lines: string[] }> => {
    const told = (one: Collections) => ({ came: ['added', 'proposals', 'proposed', 'listed', 'renamed', 'rests'].includes(one.said) ? 'done' as const : 'not-done' as const, lines: collectionsLines(one) });
    if (!opens) return told({ said: 'not yet' });
    const now = await seen();
    const all = now.cards.cards.map(({ name }) => name).filter((name) => mayBring(now.cards.cards, here, name, 'collection'));
    const own = asked.isPerson ? undefined : (await whoseIs(asked.names)).area;
    const areas = asked.isPerson ? all : all.filter((name) => name === own);
    const { does, name = '', to = '', folder = '', files, all: isAll } = asked;
    // These two are the person's alone, who has proved it at their terminal.
    if (does === 'proposals' || does === 'yes') {
      if (!asked.isPerson) return told({ said: 'no such proposal', name });
      return told(does === 'yes' ? await yes(collections, name) : await proposals(collections, (one) => toldAs(one, homes), asked.name));
    }
    if (does === 'list') return told(await listed(collections, areas, (one) => toldAs(one, homes)));
    if (does === 'rename') return told(await rename(collections, areas, name, to));
    if (does === 'rest') return told(await restCollection(collections, areas, name));
    if (areas.length > 1 && asked.area === undefined) return told({ said: 'which area', areas });
    const area = asked.area ?? areas[0] ?? own ?? '';
    if (!areas.includes(area) || !isTaken(area, 'collection')) return told({ said: 'not here', area });
    if (!now.stand) return told({ said: 'not yet' });
    const real = (await now.namesOf(folder)).at(-1)!;
    return told(await add({ folders, list: collections, mayLie: mayLieIn(now), now: clock.now(), here }, { name, folder: real, area, by: asked.isPerson ? 'the person' : 'an agent', ...files === undefined ? {} : { files }, ...isAll ? { all: true } : {} }));
  };
  const waits = makeWaits({ clock, waiting, repositories, seen, here, homes, isTaken }, shelf);
  const whatWaits = async (): Promise<WhatWaits> =>
    opens ? waits.list(opens.brings.flatMap(({ area, kinds }) => kinds.some((kind) => kind === 't3' || kind === 'claude-code') ? [area] : []), isPart) : { isNew: true };
  return { round, whoseIs, whatWaits, settle: waits.settle, older, collections: changeCollections };
}

/** Round after round, each a minute after the one before, or at once when there is more to bring. `fails` hears of a fault that nobody expected. */
export function keepLooking({ round }: { round(): Promise<boolean> }, clock: Clock, fails: (error: unknown) => void) {
  const next = () => { round().then((more) => { if (more) next(); else clock.later(MINUTE, next); }, fails); };
  next();
}
