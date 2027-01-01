import { createHash } from 'node:crypto';
import type { Chance } from '../src/both/time/ports/chance.ts';
import type { Clock } from '../src/both/time/ports/clock.ts';
import { signOf, type Right } from '../src/both/areas/offers.ts';
import { addressAs, certificateOf, joinedIn, keyFrom, publicHalf, shownOf, written, type Address, type Brought, type FilePart, type Order, type Thing, type Trouble, type WriterLine } from '../src/both/line/offers.ts';
import { apartOf, isOlder, olderOf } from '../src/store/records/domain/apart.ts';
import type { Own } from '../src/store/copies/domain/night.ts';
import { forget, proven } from '../src/store/search/offers.ts';
import { compares, makeLists } from '../src/store/app/lists.ts';
import { makeReader } from '../src/store/app/reader.ts';
import { makeStore } from '../src/store/app/store.ts';
import { makeStandIn } from '../src/store/app/stand-in.ts';
import { makeWriter } from '../src/store/app/writer.ts';
import { callsDoor, type OpenLine } from '../src/store/doors/calls.ts';
import { lineLog, starting } from '../src/store/doors/lines.ts';
import { cardsOf } from './ports/both/areas/card-files.ts';
import { keptLog } from './ports/both/faults/log.ts';
import { helpersOf, type Fate, type Start } from './ports/both/line/helper-lines.ts';
import { networkTo, type Break } from './ports/both/line/store-line.ts';
import { takerWith } from './ports/asker/asking/own-taker.ts';
import { givenOn, type GivenFile } from './ports/store/handing/given.ts';
import { copiesOn } from './ports/store/copies/night-copy.ts';
import { goBackOn, wayBackOn } from './ports/store/copies/way-back.ts';
import { FLOOR, olderFloorFrom } from '../src/both/room/offers.ts';
import { roomOn } from './ports/both/room/disk-room.ts';
import { listsOn } from './ports/store/older/older-lists.ts';
import { ordersOn } from './ports/store/person/orders.ts';
import { filesOn } from './ports/store/records/files.ts';
import { smallerOn } from './ports/store/records/smaller.ts';
import { ownNoteOn } from './ports/asker/asking/own-note.ts';
import { ownStoreOn, type StoreFile } from './ports/asker/asking/own-store.ts';
import { makeCheck } from '../src/asker/app/check.ts';
import { makeCollections, makeOpenCollections } from '../src/asker/app/collections.ts';
import { makeComputers } from '../src/asker/app/computers.ts';
import { makeOlder } from '../src/asker/app/older.ts';
import { makeOlderLists } from '../src/asker/app/older-lists.ts';
import { makeOpen } from '../src/asker/app/open.ts';
import { makeRecords } from '../src/asker/app/records.ts';
import { makeHello } from '../src/asker/app/hello.ts';
import { makeLayDown } from '../src/asker/app/lay-down.ts';
import { makeWaiting } from '../src/asker/app/waiting.ts';
import { modelOn, type Modelled } from './ports/store/search/meaning-model.ts';
import { vectorsOn } from './ports/store/search/vectors.ts';
import { proofOn } from './ports/store/person/proof.ts';
import { computersOn } from './ports/store/state/computers.ts';
import type { Caller } from '../src/asker/asking/offers.ts';
import { terminalDoor } from '../src/asker/doors/terminal.ts';
import { newFileOn } from './ports/asker/asking/new-file.ts';
import { proposalOn } from './ports/asker/asking/proposal.ts';
import { terminalWith } from './ports/asker/asking/terminal.ts';
import { callerWith } from './ports/asker/asking/caller.ts';
import { placesOn } from './ports/store/records/places.ts';
import { readingAnewOn } from './ports/store/records/reading-anew.ts';
import { readingOn } from './ports/store/records/reading.ts';
import { emptyDisk, notFull, recordsOn, writes, type Disk } from './ports/store/records/records.ts';
import { registerOn } from './ports/store/records/register.ts';
import { ALWAYS_REAL } from './real-only.ts';
import { openTaker, type TakersThings } from './taker.ts';

/** `keys` names the computers that have joined. `weighed`: of so many texts with a word a search finds the best, when it is not as many as in the program. `isNew`: nobody has chosen a passphrase. Else it is `the passphrase`. `at`: where other computers reach its store, and `keeps`: it has one that no other reaches. `model`: its release has a program for the search by meaning. `readers`: of one area, when they are not as many as in the program. */
export type Computer = { cards: Record<string, unknown>; keys: string[]; weighed?: number; readers?: number; isNew?: true; at?: string; keeps?: true; model?: Partial<Modelled> };
type Typed = Parameters<typeof terminalWith>[0];
/** What of a computer outlives its programs. The index is made anew from the records. */
export type Things = { disk: Disk; given: GivenFile; taker: TakersThings; own?: StoreFile; model?: Modelled };
/** The stores that other computers reach, by their addresses: the certificate of each, and the line there from a computer. */
export type Stores = Map<string, { certificate: string; from(computer: string): Promise<ReturnType<typeof networkTo>> }>;

/** So little that a few things of an older archive are too many. */
const UNPACKED = 1000;
const ENDLESS = Number.MAX_SAFE_INTEGER;

const made = new Map<string, string>();
/** The same computer has the same key in each world. */
const privateOf = (computer: string) => {
  const key = made.get(computer) ?? keyFrom(createHash('sha256').update(computer).digest());
  made.set(computer, key);
  return key;
};
const halves = new Map<string, string>();
const keyOf = (computer: string) => {
  const half = halves.get(computer) ?? publicHalf(privateOf(computer));
  halves.set(computer, half);
  return half;
};
const shown = new Map<string, string>();
/** What this computer shows of its key. */
export const shownBy = (computer: string) => {
  const its = shown.get(computer) ?? shownOf(privateOf(computer));
  shown.set(computer, its);
  return its;
};
type Fault = { name: string; about: string; times: number | 'always'; later?: number };

/** One computer: its disk, its programs, and what may go wrong with each of them. */
export function openComputer(name: string, { cards, keys, weighed, readers, isNew, at, keeps, model }: Computer, clock: Clock & { set(to: string): void }, chance: Chance, stores: Stores, saved?: Things) {
  const files = { ...cards };
  const [log, life]: string[][] = [[], []];
  const disk = { ...emptyDisk(), ...saved?.disk };
  if (!isNew) disk.passphrase ??= { shown: 'the passphrase', at: clock.now(), isAnew: false };
  const orders = ordersOn(disk);
  for (const one of keys) void orders.give(one, keyOf(one));
  const given: GivenFile = saved?.given ?? new Map();
  const indexes = new Map<string, ReturnType<typeof ALWAYS_REAL.indexFiles>>();
  const indexOf = (sign: string) => {
    const files = indexes.get(sign) ?? ALWAYS_REAL.indexFiles();
    indexes.set(sign, files);
    return files;
  };
  /** Whether this fails now, because somebody said so. */
  const fails = (what: keyof Disk['full']) => {
    if (!disk.full[what]) return false;
    disk.full[what] -= 1;
    return true;
  };
  /** Whether the program is of an earlier release, which can read less of each thing. */
  let readsLess: boolean | 'no word' = false;
  /** What a start of the writer has of the index. */
  const indexWriting = () => {
    const index = ALWAYS_REAL.indexWriting(indexOf, chance, undefined, disk.copies?.life);
    const add: typeof index.add = (area, file, upTo, entries, ...more) => index.add(area, file, upTo, readsLess ? entries.map((one) => ({ ...one, said: readsLess === 'no word' ? [] : one.said.map((said) => ({ ...said, text: `${said.text.slice(0, 9)} (cut)` })), title: undefined, given: undefined, unread: true, lacks: undefined })) : entries, ...more);
    const fits = <T extends unknown[], R>(what: 'index' | 'anew', work: (...given: T) => Promise<R>) => async (...given: T) => fails(what) ? 'full' as const : work(...given);
    return { ...index, add: fits('index', add), anew: fits('anew', index.anew) };
  };
  /** Of the store's own disk. A number that goes from one program to another. */
  const room = { size: ENDLESS, used: () => 0 };
  const kills = new Map<string, Fate>();
  const killed: string[] = [];
  const holds = new Map<string, PromiseWithResolvers<void>>();
  const held = new Map<string, PromiseWithResolvers<void>>();
  const failing = new Map<string, number>();
  let faults: Fault[] = [];

  /** Stands still here when somebody holds the program. */
  const pause = async (program: string) => {
    const hold = holds.get(program);
    holds.delete(program);
    await hold?.promise;
  };
  const inside = (program: string, answer: (line: unknown) => Promise<unknown>) => async (line: unknown) => {
    await pause(program);
    const fault = faults.find((one) => one.name === program && one.times !== 0 && JSON.stringify(line).includes(one.about));
    if (fault?.later) fault.later -= 1;
    else if (fault) {
      if (fault.times !== 'always') fault.times -= 1;
      throw new Error(`choked on ${JSON.stringify(line)}`);
    }
    return answer(line);
  };
  const startOf = (program: string, open: (say: (text: string) => void) => Promise<(line: unknown) => Promise<unknown>>): Start => (say) => starting(lineLog(say), async () => {
    await pause(program);
    const left = failing.get(program) ?? 0;
    if (left) {
      failing.set(program, left - 1);
      throw new Error(`cannot open the files of ${program}`);
    }
    return inside(program, await open(say));
  });

  /** The orders of the night, on which wrong passphrases are counted also after another start. */
  const lent = () => { const { keys = [], passphrase, rights } = structuredClone(disk.copies!.last!.disk); return { keys, wrong: disk.wrong ??= new Map(), ...passphrase ? { passphrase } : {}, ...rights ? { rights } : {} }; };

  const lists = new Map<string, Map<string, string[]>>();
  const listRoom = { lines: Infinity };
  const helpers = helpersOf({
    lists: startOf('lists', async () => {
      const write = makeLists({ clock, reading: readingAnewOn(disk), lists: (folder) => listsOn(lists, folder, listRoom), floor: 45 * 1024 ** 3 });
      return (line) => write(line as Parameters<typeof write>[0]);
    }),
    writer: startOf('writer', async (say) => {
      // As the door writes it to stdout.
      // The one before is gone, and the system gave up what it held.
      disk.held = false;
      if (goBackOn(disk)) for (const files of indexes.values()) files.forms().forEach(files.remove);
      const way = wayBackOn(disk);
      const broken = await way.broken();
      if (broken) {
        const from = !broken.files.includes('orders') ? disk : broken.night && lent();
        const standIn = await makeStandIn({ clock, here: name, key: keyOf(name), way, broken, ...from ? { orders: ordersOn(from), proof: proofOn(from, clock) } : {}, tell: (told) => say(written({ told })) });
        await standIn({ do: 'look' });
        return (line) => standIn(line as WriterLine);
      }
      const writer = await makeWriter({ clock, chance, here: name, ...at === undefined ? {} : { at }, shown: shownBy(name), unpacked: UNPACKED, cards: cardsOf(files, name), records: recordsOn(disk), files: filesOn(disk), smaller: smallerOn(disk), log: lineLog(say), pictures: { on: () => disk.smallerWord?.trim() === 'smaller', begin: () => { disk.smallerWord ??= 'smaller'; } }, register: registerOn(disk), places: placesOn(disk), orders, proof: proofOn(disk, clock), computers: computersOn(disk), index: indexWriting(), indexOf: (area) => ALWAYS_REAL.index(indexOf(area)), vectors: (area) => vectorsOn(disk, area), copy: copiesOn(disk), way, room: roomOn(room), there: roomOn(room), floor: FLOOR, olderFloor: () => olderFloorFrom(undefined), zone: 'Europe/Berlin', tell: (told) => say(written({ told })) });
      await writer({ do: 'look' });
      return (line) => writer(line as WriterLine);
    }),
    reader: (area) => startOf(`reader ${area}`, async () => {
      const files = indexOf(signOf(area));
      return makeReader({ clock, chance, reading: readingOn(disk), given: givenOn(given, () => fails('given')), vectors: vectorsOn(disk, signOf(area)), index: ALWAYS_REAL.index({
        ...files,
        forms: () => fails('seen') ? [] : files.forms(),
        open: (form) => {
          if (fails('opened')) throw Object.assign(new Error('file is not a database'), { errcode: 26 });
          return files.open(form);
        },
      }, undefined, weighed) }, area);
    }),
  }, {
    fate: (program) => {
      const fate = kills.get(program);
      if (fate) killed.push(program);
      kills.delete(program);
      return fate;
    },
    log: keptLog(log),
    life,
  });
  let store: ReturnType<typeof makeStore> | undefined;
  const modelled: Modelled | undefined = saved?.model ?? (model && { isHere: false, published: 'here', files: {}, asked: [], fetched: 0, ends: 0, ...model });
  const opened = () => store ??= makeStore({ clock, helpers, log: keptLog(log), ...readers ? { readers } : {}, ...modelled ? { model: modelOn(modelled, () => pause('model'), clock, () => pause('ollama')) } : {} });
  let door: Promise<ReturnType<typeof callsDoor>> | undefined;
  /** The door opens once the store has started. */
  const atDoor = () => door ??= opened().then((store) => callsDoor({ store, clock, log: keptLog(log) }));
  const networks = new Map<string, ReturnType<typeof networkTo>>();
  const network = async (from: string) => {
    const line = networks.get(from) ?? networkTo(await atDoor(), keyOf(from), clock, from === name ? undefined : from);
    networks.set(from, line);
    return line;
  };
  if (at !== undefined) stores.set(at, { certificate: certificateOf(privateOf(name)), from: network });
  const own: StoreFile = saved?.own ?? (keeps || at !== undefined ? { text: certificateOf(privateOf(name)) } : {});
  /** The line to the store at this address, which a computer knows by this certificate. */
  const lineTo = async (from: string, to: Address & { certificate: string }) => {
    const store = stores.get(addressAs(to));
    if (store?.certificate === to.certificate) return store.from(from);
    const said = { said: store ? 'stranger' as const : 'away' as const };
    const nobody = async () => said;
    return { beat: nobody, bring: nobody, file: nobody, ask: nobody, order: nobody, close: () => {} };
  };
  /** The line to the store that this computer belongs to: its own, until it joins another one. */
  let spoken: { close(): void } | undefined;
  const ownLine = async () => {
    const to = joinedIn(own.text ?? '');
    const line = 'host' in to ? await lineTo(name, to) : await network(name);
    spoken = line;
    return line;
  };
  const taker = openTaker({ name, home: '/ada', saved: saved?.taker, clock, cards: files, store: () => joinedIn(own.text ?? ''), line: { beat: async (...given) => (await ownLine()).beat(...given), bring: async (things) => (await ownLine()).bring(things), file: async (part) => (await ownLine()).file(part) }, hangUp: () => { spoken?.close(); } });
  const knocks: { line: OpenLine; came?: (text: string) => void }[] = [];
  const ended: number[] = [];

  const onOwn = () => {
    const to = joinedIn(own.text ?? '');
    return 'on' in to ? to.on : name;
  };
  const computersOf = async (who: Awaited<ReturnType<Caller['who']>>, typed: Typed, shown: string[], from = name) => makeComputers({
    caller: callerWith(who), terminal: terminalWith(typed, shown),
    store: from === name ? await ownLine() : await network(from), on: name, zone: 'Europe/Berlin', here: from, shown: shownBy(from), ownStore: ownStoreOn(own),
    lineTo: (to) => ({ order: async (order) => (await lineTo(from, to)).order(order) }),
  });
  const recordsOf = async (who: Awaited<ReturnType<Caller['who']>>, zone = 'Europe/Berlin') => makeRecords({ clock, caller: callerWith(who), taker: takerWith(taker.answers), store: await ownLine(), on: onOwn(), zone });
  /** What `records` wrote into new files, by their paths. */
  const laidDown: Record<string, Uint8Array> = {};
  const layDownOf = async (who: Awaited<ReturnType<Caller['who']>>) => makeLayDown({ records: await recordsOf(who), file: newFileOn(laidDown) });
  /** A store whose archive is away has no key, and answers nobody. */
  const orWithout = <T extends { order: unknown }>(store: T) => own.away === undefined ? store : { ...store, order: async () => ({ said: 'away' as const }) };
  const checkOf = async (who: Awaited<ReturnType<Caller['who']>>, typed?: Typed) => makeCheck({ caller: callerWith(who), terminal: terminalWith(typed, []), clock, taker: takerWith(taker.answers), note: ownNoteOn(taker.saves().note), store: orWithout(await ownLine()), ownStore: ownStoreOn(own), here: name, shown: shownBy(name), zone: 'Europe/Berlin', cardsAt: async () => ['~/.oma/areas'] });
  const collectionsOf = async (who: Awaited<ReturnType<Caller['who']>>, typed?: Typed, shown: string[] = []) => ({ openCollections: makeOpenCollections({ caller: callerWith(who), terminal: terminalWith(typed, shown), taker: takerWith(taker.answers), clock, here: name, store: await ownLine(), on: onOwn(), zone: 'Europe/Berlin' }), collections: makeCollections({ caller: callerWith(who), taker: takerWith(taker.answers), clock, here: name, on: onOwn(), zone: 'Europe/Berlin' }), at: (folder: string) => folder });
  const helloOf = (who: Awaited<ReturnType<Caller['who']>>) => makeHello({ caller: callerWith(who), taker: takerWith(taker.answers), ownStore: ownStoreOn(own) });
  const openOf = async (who: Awaited<ReturnType<Caller['who']>>, typed: Typed, shown: string[], from = name) => makeOpen({ caller: callerWith(who), terminal: terminalWith(typed, shown), store: orWithout(await network(from)), ownStore: ownStoreOn(own), on: name, zone: 'Europe/Berlin', at: (file) => file });
  /** Somebody sits at a terminal and has not typed yet. */
  let sits: PromiseWithResolvers<string> | undefined;
  /** The files that somebody laid down for `records`, by their paths. */
  const laid: Record<string, string> = {};
  const waitingOf = async (who: Awaited<ReturnType<Caller['who']>>, typed: Typed, shown: string[]) => makeWaiting({ caller: callerWith(who), terminal: terminalWith(typed, shown, () => (sits = Promise.withResolvers<string>()).promise), clock, taker: takerWith(taker.answers), store: await ownLine(), on: onOwn(), here: name, zone: 'Europe/Berlin' });
  const olderFor = async (who: Awaited<ReturnType<Caller['who']>>, typed: Typed, shown: string[], from = name, terminal = terminalWith(typed, shown, () => (sits = Promise.withResolvers<string>()).promise)) => makeOlder({ caller: callerWith(who), terminal, store: await network(from), on: name, zone: 'Europe/Berlin', taker: takerWith(taker.answers), chance, proposal: proposalOn(laid) });
  /** Each `records` that somebody starts has a line of its own, and this one may wait on it for long. */
  const listsOf = async (who: Awaited<ReturnType<Caller['who']>>, typed: Typed, shown: string[], from = name) => makeOlderLists({ caller: callerWith(who), terminal: terminalWith(typed, shown), store: from === name && !('host' in joinedIn(own.text ?? '')) ? networkTo(await atDoor(), keyOf(name), clock) : from === name ? await ownLine() : await network(from), on: onOwn(), zone: 'Europe/Berlin', at: (folder) => folder });
  const heldIn = (sign: string) => (disk.areas.get(sign) ?? []).flatMap((part) => part.pieces.map((piece) => ({ ...piece, week: part.week, part: part.part, packed: part.packed, damaged: part.damaged })));
  const filesIn = (sign: string) => [...disk.files].flatMap(([name, { whole }]) => whole && name.startsWith(`${sign} `) ? [name.split(' ')[1]!] : []);
  return {
    log,
    life,
    saves: (): Things => ({ disk: { ...disk, held: false, full: notFull() }, given, taker: taker.saves(), own, ...modelled ? { model: modelled } : {} }),
    /** Its model for the search by meaning, and what that was asked. */
    model: modelled,
    changesModel: (what: Partial<Modelled>) => { Object.assign(modelled!, what); },
    /** What this area has for the search by meaning, by week. */
    vectors: (area: string) => disk.vectors?.get(signOf(area)),
    /** The programs that somebody killed, each time that one died of it. */
    killed,
    now: clock.now,
    /** So many writes that somebody wanted to fail have not come yet. */
    toFail: () => Object.values(disk.full).reduce((so, one) => so + one, 0),
    taker,
    /** What the store heard last of this computer's own trouble. */
    troubleOf: async (computer: string) => (await atDoor()).troubleOf(computer),
    open: () => { void opened(); },
    bring: async (things: Thing[], from = name) => {
      const answers = await (await opened()).bring(keyOf(from), things);
      return Array.isArray(answers) ? answers.map(({ said }) => said) : answers;
    },
    /** Without a word of how far it is there, it brought everything of each area that has a card. */
    /** Every message that goes from that computer to the store here from now on, word for word. */
    listens: async (from = name) => (await network(from)).listens(),
    beat: async (from = name, now = clock.now(), trouble?: Trouble, areas: Brought[] = Object.values(files).flatMap((card) => { const { name: area } = (card ?? {}) as { name?: unknown }; return typeof area === 'string' ? [{ area, upTo: now, waits: 0 }] : []; }), marks?: string[]) => (await network(from)).beat(now, trouble, areas, undefined, marks),
    send: async (things: Thing[], from = name) => (await network(from)).bring(things),
    /** The person types a word at this computer, or at the one of this name. */
    order: async (order: Exclude<Order['order'], 'add' | 'restore' | 'whose' | 'older lists' | 'meaning' | 'counting'>, proof?: string, from = name, rights: Right[] = []) => (await network(from)).order({ ...order === 'allow' ? { order, rights } : { order }, zone: 'Europe/Berlin', ...proof === undefined ? {} : { proof } }),
    breaks: async (how: Break, from = name, later = 0) => (await network(from)).breaks(how, later),
    arrive: async (from = name) => (await network(from)).arrive(),
    hangUp: async (from = name) => (await network(from)).close(),
    /** Opens so many lines that nobody of ours opens, and shows this computer's key on each, or none. They come from this address, or `each` from another one, or without one from this computer itself. */
    knock: async (times: number, from?: string, address?: string) => {
      const at = await atDoor();
      for (let n = 0; n < times; n++) {
        const knock = knocks.length;
        const line = at.open(() => { ended.push(knock); }, address === 'each' ? `wren ${n}` : address);
        knocks.push({ line });
        if (from) line.shows(keyOf(from));
      }
    },
    knocks: () => knocks.length,
    /** Something on one of these lines. Without the text the message stays on its way until it `comes`. */
    say: async (knock: number, path: string, text?: string, length = Buffer.byteLength(text ?? 'x')) => {
      const one = knocks[knock]!;
      return one.line.message(path, length, () => text === undefined ? new Promise((done) => { one.came = (all) => done({ text: all }); }) : Promise.resolve({ text }));
    },
    comes: (knock: number, text: string) => knocks[knock]!.came?.(text),
    /** Which of these lines the store has ended, in this order. */
    ended: () => ended,
    /** Gives this computer its key, or the one of this name. */
    joins: async (computer: string, key = computer) => { await orders.give(computer, keyOf(key)); await (await opened()).cardsChanged(); },
    takeBack: async (computer: string) => { await orders.takeBack(computer, clock.now()); await (await opened()).cardsChanged(); },
    /** How often its disk was waited for. */
    writes: () => writes.get(disk) ?? 0,
    /** The pieces of an area, as they lie on the disk. */
    held: (area: string) => heldIn(signOf(area)),
    /** The checksums of the whole files of an area. */
    files: (area: string) => filesIn(signOf(area)),
    /** The checksums of the originals of which only a smaller form stands, in an area and in what is kept apart in it. */
    smaller: (area: string) => [signOf(area), apartOf(signOf(area))].flatMap((folder) => [...disk.smaller?.keys() ?? []].flatMap((name) => name.startsWith(`${folder} `) ? [name.split(' ')[1]!] : [])),
    /** Something is wrong with what makes pictures smaller here, or no longer. */
    pictures: (how: NonNullable<Disk['pictures']>) => { disk.pictures = how; },
    /** The person writes this into the file about smaller pictures, or deletes it. */
    smallerFile: (word?: string) => { disk.smallerWord = word; },
    /** The pieces and the files that are kept apart in an area. */
    apart: (area: string) => ({ held: heldIn(apartOf(signOf(area))), files: filesIn(apartOf(signOf(area))) }),
    /** What an older archive handed over for an area, and what of it is kept apart. */
    older: (area: string) => {
      const [own, apart] = [olderOf(signOf(area)), apartOf(olderOf(signOf(area)))];
      return { held: heldIn(own), files: filesIn(own), apart: { held: heldIn(apart), files: filesIn(apart) } };
    },
    /** Holds the lists in the first folder against those of the older archive in the second. */
    compares: (ours: string, theirs: string) => compares({ lists: (folder) => listsOn(lists, folder, listRoom), floor: 45 * 1024 ** 3 }, ours, theirs),
    /** The disk has room for so many more lines of lists. */
    listsHave: (lines = Infinity) => { listRoom.lines = lines; },
    /** The folders with such lists, each with its lines by the name of the list. */
    lists,
    /** Somebody takes away the folder of an area with what an older archive handed over. The writer has its files open until its next start. */
    dropOlder: (area: string) => {
      const own = olderOf(signOf(area));
      delete disk.marks?.[signOf(area)];
      for (const all of [disk.areas, disk.registers, disk.files]) for (const name of [...all.keys()]) if (name.startsWith(own)) all.delete(name);
    },
    sendPart: async (part: FilePart) => (await network(name)).file(part),
    places: () => Object.fromEntries(disk.places.of),
    fill: (what: keyof Disk['full'], times: number) => { disk.full[what] = times; },
    /** The copy that counts: when it was begun, and the ids that it holds of an area. */
    copy: (area: string) => { const last = disk.copies?.last; return last && { at: last.night.at, ids: (last.disk.areas.get(signOf(area)) ?? []).flatMap(({ pieces }) => pieces).map(({ id }) => id) }; },
    /** The checksums of the originals of an area of which the copy that counts holds only a smaller form. */
    copiedSmaller: (area: string) => [...disk.copies?.last?.disk.smaller?.keys() ?? []].flatMap((name) => name.startsWith(`${signOf(area)} `) ? [name.split(' ')[1]!] : []),
    /** The writer moves a file of an area to what is kept apart in it, as it does when it hears that the file has to be. */
    setsApart: (area: string, sum: string) => filesOn(disk).setApart(signOf(area), sum),
    /** What of an area the archive had that was replaced. */
    replaced: (area: string) => disk.copies?.replaced?.areas.get(signOf(area))?.flatMap(({ pieces }) => pieces).map(({ id }) => id),
    /** So many bytes are free on the disk of the store. */
    storeHas: (bytes?: number) => { room.size = bytes ?? ENDLESS; },
    /** A file of the copy that counts is no longer what was written. */
    spoilCopy: () => { disk.copies!.last!.damaged = true; },
    /** One of the files that the writer cannot start without is damaged or gone, and the writer ends over it. */
    breakOwn: (what: Own) => {
      disk.broken = (['state', 'orders'] as const).filter((one) => one === what || disk.broken?.includes(one));
      faults.push({ name: 'writer', about: '', times: 1 });
    },
    /** The disk with this folder, which a setting names for the archive, is away, or there again. */
    unplugArchive: (folder: string | undefined) => {
      if (folder === undefined) delete own.away;
      else own.away = folder;
    },
    /** The folder that somebody named for the copies is away, or there again. */
    unplug: (isAway: boolean) => { (disk.copies ??= {}).away = isAway || undefined; },
    /** What a deletion does to the index. */
    forget: (area: string, numbers: number[]) => forget(indexWriting(), signOf(area), numbers),
    proven: (area: string, numbers: number[]) => proven(indexWriting(), signOf(area), numbers),
    /** The indexes are those that the release before made, and the writer starts anew. */
    ageIndex: () => { for (const files of indexes.values()) files.age(); },
    lose: (what: 'register' | 'register of the older' | 'places' | 'index' | 'files') => {
      if (what === 'index') for (const files of indexes.values()) files.forms().forEach(files.remove);
      else if (what === 'files') { disk.files.clear(); disk.smaller?.clear(); }
      else if (what === 'register') disk.registers.clear();
      else if (what === 'register of the older') for (const area of disk.registers.keys()) { if (isOlder(area)) disk.registers.delete(area); }
      else disk.places = { of: new Map(), upTo: new Map() };
    },
    readsLess: (does: boolean | 'no word') => { readsLess = does; },
    /** What can happen to the last file of an area on the disk, while the writer is not there or does not look. */
    spoil: (area: string, how: 'a line' | 'about' | 'whole' | 'shut' | 'chokes' | 'mended' | 'gone' | 'older', isOlder = false) => {
      const parts = disk.areas.get(isOlder ? olderOf(signOf(area)) : signOf(area))!;
      if (how === 'gone') parts.pop();
      else if (how === 'older') parts.push({ ...parts.at(-1)!, pieces: parts.pop()!.pieces.slice(0, -1) });
      else if (how === 'mended') for (const part of parts) part.damaged = undefined;
      else parts.at(-1)!.damaged = how;
    },
    /** A question that is already at the store, from this computer or another one. */
    ask: async (area: string, question: unknown, { from = name, ...more }: { from?: string; conversations?: { source: string; place: string }[]; zone?: string; day?: string } = {}) => (await opened()).ask(from, { area, conversations: [], zone: 'UTC', day: clock.now().slice(0, 10), ...more, question }),
    /** What `records` does for an agent in the conversation with these names. */
    records: async (conversations: { source: string; place: string }[], question: object, zone?: string) => (await recordsOf({ conversations }, zone))(question),
    /** The line that somebody types after `records`. */
    types: async (who: Awaited<ReturnType<Caller['who']>>, ...typed: string[]) => terminalDoor({ records: await recordsOf(who), layDown: await layDownOf(who), open: await openOf(who, undefined, []), waiting: await waitingOf(who, undefined, []), older: await olderFor(who, undefined, []), olderLists: await listsOf(who, undefined, []), computers: await computersOf(who, undefined, []), check: await checkOf(who), hello: helloOf(who), ...await collectionsOf(who) }, typed),
    /** The person types `records` and this word in a window of their own, or in this one, and then these lines, at this computer or at the one of this name. */
    opens: async (word: string, typed: Typed, { who = "nobody's", from = name }: { who?: Awaited<ReturnType<Caller['who']>>; from?: string } = {}) => {
      const shown: string[] = [];
      const { code, text } = await terminalDoor({ records: await recordsOf(who), layDown: await layDownOf(who), open: await openOf(who, typed, shown, from), waiting: await waitingOf(who, typed, shown), older: await olderFor(who, typed, shown, from), olderLists: await listsOf(who, typed, shown, from), computers: await computersOf(who, typed, shown, from), check: await checkOf(who, typed), hello: helloOf(who), ...await collectionsOf(who, typed, shown) }, word.split(' '));
      return { code, shown: [...shown, ...text ? text.split('\n') : []] };
    },
    laidDown: (path: string) => laidDown[path],
    lays: (path: string, text: string) => { laid[path] = text; },
    /** Whoever sat at a terminal and waited types this now. */
    typesNow: (text: string) => sits?.resolve(text),
    /** What the index has of a thing, also when no search finds it. */
    entries: async (area: string, { source, place, id }: { source: string; place: string; id: string }) => {
      const all = (disk.areas.get(signOf(area)) ?? []).flatMap(({ pieces }) => pieces).filter((one) => one.source === source && one.place === place);
      if (!all.length) return [];
      const entries = await ALWAYS_REAL.index(indexOf(signOf(area))).look((look) => look.conversation(all.at(-1)!.number)?.entries() ?? []);
      return typeof entries === 'string' ? [] : entries.filter((one) => one.id === id);
    },
    /** Whether the reader noted that this conversation got what the key opens. */
    given: (area: string, key: string, conversation: string) => given.get(signOf(area))?.given.has(JSON.stringify([key, conversation])) ?? false,
    card: (file: string, said: unknown) => {
      files[file] = said;
      void opened().then((one) => one.cardsChanged());
    },
    uncard: (file: string) => {
      delete files[file];
      void opened().then((one) => one.cardsChanged());
    },
    set: (to: string) => clock.set(to),
    kill: (program: string, how: Fate) => { kills.set(program, how); },
    fault: (program: string, about: string, times: number | 'always', later?: number) => { faults.push({ name: program, about, times, later }); },
    mend: () => {
      faults = [];
      disk.full = notFull();
    },
    failStart: (program: string, times: number) => { failing.set(program, times); },
    hold: (program: string) => {
      const hold = Promise.withResolvers<void>();
      holds.set(program, hold);
      held.set(program, hold);
    },
    release: (program: string) => held.get(program)?.resolve(),
  };
}
