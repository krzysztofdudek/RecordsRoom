import type { Chance } from '../src/both/time/ports/chance.ts';
import type { Clock } from '../src/both/time/ports/clock.ts';
import { signOf } from '../src/both/areas/offers.ts';
import { written, type Brought, type Order, type Thing, type Trouble, type WriterLine } from '../src/both/line/offers.ts';
import { apartOf } from '../src/store/records/domain/apart.ts';
import { forget, proven } from '../src/store/search/offers.ts';
import { makeReader } from '../src/store/app/reader.ts';
import { makeStore } from '../src/store/app/store.ts';
import { makeWriter } from '../src/store/app/writer.ts';
import { callsDoor, type OpenLine } from '../src/store/doors/calls.ts';
import { lineLog, starting } from '../src/store/doors/lines.ts';
import { cardsOf } from './ports/both/areas/card-files.ts';
import { keptLog } from './ports/both/faults/log.ts';
import { helpersOf, type Fate, type Start } from './ports/both/line/helper-lines.ts';
import { networkTo, type Break } from './ports/both/line/store-line.ts';
import { takerWith } from './ports/asker/asking/own-taker.ts';
import { givenOn, type GivenFile } from './ports/store/handing/given.ts';
import { ordersOn } from './ports/store/person/orders.ts';
import { filesOn } from './ports/store/records/files.ts';
import { makeOpen } from '../src/asker/app/open.ts';
import { makeRecords } from '../src/asker/app/records.ts';
import { proofOn } from './ports/store/person/proof.ts';
import { computersOn } from './ports/store/state/computers.ts';
import type { Caller } from '../src/asker/asking/offers.ts';
import { terminalDoor } from '../src/asker/doors/terminal.ts';
import { terminalWith } from './ports/asker/asking/terminal.ts';
import { callerWith } from './ports/asker/asking/caller.ts';
import { placesOn } from './ports/store/records/places.ts';
import { readingOn } from './ports/store/records/reading.ts';
import { emptyDisk, notFull, recordsOn, writes, type Disk } from './ports/store/records/records.ts';
import { registerOn } from './ports/store/records/register.ts';
import { ALWAYS_REAL } from './real-only.ts';
import { openTaker, type TakersThings } from './taker.ts';

/** `keys` names the computers that have joined. `weighed`: of so many texts with a word a search finds the best, when it is not as many as in the program. `isNew`: nobody has chosen a passphrase. Else it is `the passphrase`. */
export type Computer = { cards: Record<string, unknown>; keys: string[]; weighed?: number; isNew?: true };
/** What of a computer outlives its programs. The index is made anew from the records. */
export type Things = { disk: Disk; given: GivenFile; taker: TakersThings };
type Fault = { name: string; about: string; times: number | 'always' };

/** One computer: its disk, its programs, and what may go wrong with each of them. */
export function openComputer(name: string, { cards, keys, weighed, isNew }: Computer, clock: Clock & { set(to: string): void }, chance: Chance, stir: () => void, saved?: Things) {
  const files = { ...cards };
  const [log, life]: string[][] = [[], []];
  const disk = { ...emptyDisk(), ...saved?.disk };
  if (!isNew) disk.passphrase ??= { shown: 'the passphrase', at: clock.now(), isAnew: false };
  const keyOf = (computer: string) => `the key of ${computer}`;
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
  /** What a start of the writer has of the index. */
  const indexWriting = () => {
    const index = ALWAYS_REAL.indexWriting(indexOf, chance);
    const fits = <T extends unknown[], R>(what: 'index' | 'anew', work: (...given: T) => Promise<R>) => async (...given: T) => fails(what) ? 'full' as const : work(...given);
    return { ...index, add: fits('index', index.add), anew: fits('anew', index.anew) };
  };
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
    if (fault) {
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

  const helpers = helpersOf({
    writer: startOf('writer', async (say) => {
      // As the door writes it to stdout.
      // The one before is gone, and the system gave up what it held.
      disk.held = false;
      const [places, register] = [placesOn(disk), registerOn(disk)];
      const writer = await makeWriter({ clock, chance, here: name, cards: cardsOf(files, name), records: recordsOn(disk), files: filesOn(disk), register: { ...register, numberOf: (...given) => { stir(); return register.numberOf(...given); } }, places: { ...places, of: (sum) => { stir(); return places.of(sum); } }, orders, proof: proofOn(disk, clock), computers: computersOn(disk), index: indexWriting(), tell: (told) => say(written({ told })) });
      await writer({ do: 'look' });
      return (line) => writer(line as WriterLine);
    }),
    reader: (area) => startOf(`reader ${area}`, async () => {
      const files = indexOf(signOf(area));
      return makeReader({ clock, chance, reading: readingOn(disk), given: givenOn(given, () => fails('given')), index: ALWAYS_REAL.index({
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
    stir,
  });
  let store: ReturnType<typeof makeStore> | undefined;
  const opened = () => store ??= makeStore({ clock, helpers });
  let door: Promise<ReturnType<typeof callsDoor>> | undefined;
  /** The door opens once the store has started. */
  const atDoor = () => door ??= opened().then((store) => callsDoor({ store, clock, log: keptLog(log) }));
  const networks = new Map<string, ReturnType<typeof networkTo>>();
  const network = async (from: string) => {
    const line = networks.get(from) ?? networkTo(await atDoor(), keyOf(from), clock);
    networks.set(from, line);
    return line;
  };
  const taker = openTaker({ name, home: '/ada', saved: saved?.taker, clock, cards: files, stir, line: { beat: async (...given) => (await network(name)).beat(...given), bring: async (things) => (await network(name)).bring(things), file: async (part) => (await network(name)).file(part) }, hangUp: () => { networks.get(name)?.close(); } });
  const knocks: { line: OpenLine; came?: (text: string) => void }[] = [];
  const ended: number[] = [];

  const recordsOf = async (who: Awaited<ReturnType<Caller['who']>>, zone = 'Europe/Berlin') => makeRecords({ clock, caller: callerWith(who), taker: takerWith(taker.whoseIs), store: await network(name), on: name, zone });
  const openOf = async (who: Awaited<ReturnType<Caller['who']>>, typed: string[] | undefined, shown: string[], from = name) => makeOpen({ caller: callerWith(who), terminal: terminalWith(typed, shown), store: await network(from), on: name, zone: 'Europe/Berlin' });
  const heldIn = (sign: string) => (disk.areas.get(sign) ?? []).flatMap((part) => part.pieces.map((piece) => ({ ...piece, week: part.week, part: part.part, packed: part.packed, damaged: part.damaged })));
  const filesIn = (sign: string) => [...disk.files].flatMap(([name, { whole }]) => whole && name.startsWith(`${sign} `) ? [name.split(' ')[1]!] : []);
  return {
    log,
    life,
    saves: (): Things => ({ disk: { ...disk, held: false, full: notFull() }, given, taker: taker.saves() }),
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
    beat: async (from = name, now = clock.now(), trouble?: Trouble, areas: Brought[] = Object.values(files).flatMap((card) => { const { name: area } = (card ?? {}) as { name?: unknown }; return typeof area === 'string' ? [{ area, upTo: now, waits: 0 }] : []; })) => (await network(from)).beat(now, trouble, areas),
    send: async (things: Thing[], from = name) => (await network(from)).bring(things),
    /** The person types a word at this computer, or at the one of this name. */
    order: async (order: Order['order'], proof?: string, from = name) => (await network(from)).order({ order, zone: 'Europe/Berlin', ...proof === undefined ? {} : { proof } }),
    breaks: async (how: Break, from = name, later = 0) => (await network(from)).breaks(how, later),
    arrive: async (from = name) => (await network(from)).arrive(),
    hangUp: async (from = name) => (await network(from)).close(),
    /** Opens so many lines that nobody of ours opens, and shows this computer's key on each, or none. */
    knock: async (times: number, from?: string) => {
      const at = await atDoor();
      for (let n = 0; n < times; n++) {
        const knock = knocks.length;
        const line = at.open(() => { ended.push(knock); });
        knocks.push({ line });
        if (from !== undefined) line.shows(keyOf(from));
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
    /** The pieces and the files that are kept apart in an area. */
    apart: (area: string) => ({ held: heldIn(apartOf(signOf(area))), files: filesIn(apartOf(signOf(area))) }),
    places: () => Object.fromEntries(disk.places.of),
    fill: (what: keyof Disk['full'], times: number) => { disk.full[what] = times; },
    /** What a deletion does to the index. */
    forget: (area: string, numbers: number[]) => forget(indexWriting(), signOf(area), numbers),
    proven: (area: string, numbers: number[]) => proven(indexWriting(), signOf(area), numbers),
    lose: (what: 'register' | 'places' | 'index' | 'files') => {
      if (what === 'index') for (const files of indexes.values()) files.forms().forEach(files.remove);
      else if (what === 'files') disk.files.clear();
      else if (what === 'register') disk.registers.clear();
      else disk.places = { of: new Map(), upTo: new Map() };
    },
    /** What can happen to the last file of an area on the disk, while the writer is not there or does not look. */
    spoil: (area: string, how: 'a line' | 'whole' | 'shut' | 'chokes' | 'mended' | 'gone' | 'older') => {
      const parts = disk.areas.get(signOf(area))!;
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
    types: async (who: Awaited<ReturnType<Caller['who']>>, ...typed: string[]) => terminalDoor({ records: await recordsOf(who), open: await openOf(who, undefined, []) }, typed),
    /** The person types `records` and this word in a window of their own, or in this one, and then these lines, at this computer or at the one of this name. */
    opens: async (word: string, typed: string[] | undefined, { who = "nobody's", from = name }: { who?: Awaited<ReturnType<Caller['who']>>; from?: string } = {}) => {
      const shown: string[] = [];
      const { code, text } = await terminalDoor({ records: await recordsOf(who), open: await openOf(who, typed, shown, from) }, word.split(' '));
      return { code, shown: [...shown, ...text ? text.split('\n') : []] };
    },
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
    fault: (program: string, about: string, times: number | 'always') => { faults.push({ name: program, about, times }); },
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
