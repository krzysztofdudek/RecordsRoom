import { openComputer, type Computer, type Stores, type Things } from './computer.ts';
import type { Fate } from './ports/both/line/helper-lines.ts';
import type { Break } from './ports/both/line/store-line.ts';
import { seededChance } from './ports/both/time/chance.ts';
import { movedTime } from './ports/both/time/clock.ts';

export type World = { firstDay: string; seed: string; computers: Record<string, Computer> };
/** One move as the journal holds it: the computer, or '' for the world, the move and what it was given. */
export type Move = [string, string, ...unknown[]];
/** A world as somebody left it: how late it was there, and what each computer keeps. */
export type Saved = { at: string; computers: Record<string, Things> };
/** What somebody was told, once they were. */
export type Said = { said?: unknown };

/** The moves of `first` are made before any program starts. Each move is written into the journal, and the world has come to rest when it returns. */
export async function openWorld({ firstDay, seed, computers }: World, first: Move[] = [], saved?: Saved) {
  const chance = seededChance(seed);
  const time = movedTime();
  const journal: string[] = [];
  const answers: Said[] = [];
  /** At rest when nothing that was called has anything left to do: Node comes to this only once every promise that can go on has gone on, however long the chain. */
  const rest = () => new Promise<void>((done) => { setImmediate(done); });
  const move = (...what: Move) => { journal.push(JSON.stringify(what)); };
  const answered = async (answer: Promise<unknown>) => {
    const one: Said = {};
    answers.push(one);
    void answer.then((said) => { one.said = said; });
    await rest();
    return one;
  };

  const stores: Stores = new Map();
  const moves = new Map(Object.entries(computers).map(([name, computer]) => {
    const on = openComputer(name, computer, time.clock(saved?.at ?? firstDay), seededChance(`${seed} ${name}`), stores, saved?.computers[name]);
    const made = async (what: unknown[], does: () => unknown) => {
      move(name, ...what as [string]);
      does();
      await rest();
    };
    return [name, {
      log: on.log,
      life: on.life,
      killed: on.killed,
      saves: on.saves,
      now: on.now,
      toFail: on.toFail,
      model: on.model,
      vectors: on.vectors,
      /** Something becomes of its model for the search by meaning, such as that it does not answer. */
      changesModel: (what: Parameters<typeof on.changesModel>[0]) => made(['changesModel', what], () => on.changesModel(what)),
      open: on.open,
      troubleOf: on.troubleOf,
      /** What the taker of this computer has and says, and a move of it or of the agent's program that it reads. */
      takers: on.taker,
      taker: <K extends keyof typeof on.taker.moves>(does: K, ...given: Parameters<typeof on.taker.moves[K]>) => made(['taker', does, ...given], () => (on.taker.moves[does] as (...all: typeof given) => unknown)(...given)),
      bring: (things: Parameters<typeof on.bring>[0], from?: string) => { move(name, 'bring', things, ...from ? [from] : []); return answered(on.bring(things, from)); },
      /** Its clock says this, or what the store's does. A taker says its trouble and how far it is too. */
      beat: (...says: Parameters<typeof on.beat>) => { move(name, 'beat', ...says); return answered(on.beat(...says)); },
      /** A delivery over the network. `bring` hands it to the store behind the door. */
      send: (things: Parameters<typeof on.send>[0], from?: string) => { move(name, 'send', things, ...from ? [from] : []); return answered(on.send(things, from)); },
      /** A word of the person, with the passphrase that they typed. */
      order: (...given: Parameters<typeof on.order>) => { move(name, 'order', ...given); return answered(on.order(...given)); },
      /** What becomes of the next message of a computer, or of the one after so many others. */
      breaks: (how: Break, from?: string, later?: number) => made(['breaks', how, ...from ? [from, ...later ? [later] : []] : []], () => on.breaks(how, from, later)),
      arrive: (from?: string) => made(['arrive', ...from ? [from] : []], () => on.arrive(from)),
      hangUp: (from?: string) => made(['hangUp', ...from ? [from] : []], () => on.hangUp(from)),
      knock: (times: number, from?: string, address?: string) => made(['knock', times, ...address ? [from ?? '', address] : from ? [from] : []], () => on.knock(times, from, address)),
      say: (knock: number, path: string, text?: string, length?: number) => { move(name, 'say', knock, path, ...text === undefined ? [] : [text, ...length ? [length] : []]); return answered(on.say(knock, path, text, length)); },
      comes: (knock: number, text: string) => made(['comes', knock, text], () => on.comes(knock, text)),
      knocks: on.knocks,
      ended: on.ended,
      joins: (computer: string, key?: string) => made(['joins', computer, ...key ? [key] : []], () => on.joins(computer, key)),
      takeBack: (computer: string) => made(['takeBack', computer], () => on.takeBack(computer)),
      held: on.held,
      listens: on.listens,
      apart: on.apart,
      older: on.older,
      compares: on.compares,
      listsHave: (lines?: number) => made(['listsHave', ...lines === undefined ? [] : [lines]], () => on.listsHave(lines)),
      lists: on.lists,
      dropOlder: (area: string) => made(['dropOlder', area], () => on.dropOlder(area)),
      sendPart: (part: Parameters<typeof on.sendPart>[0]) => { move(name, 'sendPart', part); return answered(on.sendPart(part)); },
      writes: on.writes,
      files: on.files,
      smaller: on.smaller,
      pictures: (how: Parameters<typeof on.pictures>[0]) => made(['pictures', how], () => on.pictures(how)),
      smallerFile: (word?: string) => made(['smallerFile', word], () => on.smallerFile(word)),
      places: on.places,
      /** So many writes of this kind fail, for the disk is full, or so many times a reader finds the index as it is while the writer puts a new one in its place. */
      fill: (what: Parameters<typeof on.fill>[0], times: number) => made(['fill', what, times], () => on.fill(what, times)),
      copy: on.copy,
      copiedSmaller: on.copiedSmaller,
      setsApart: (area: string, sum: string) => made(['setsApart', area, sum], () => on.setsApart(area, sum)),
      replaced: on.replaced,
      storeHas: (bytes?: number) => made(['storeHas', ...bytes === undefined ? [] : [bytes]], () => on.storeHas(bytes)),
      spoilCopy: () => made(['spoilCopy'], on.spoilCopy),
      breakOwn: (what: Parameters<typeof on.breakOwn>[0]) => made(['breakOwn', what], () => on.breakOwn(what)),
      unplugArchive: (folder: string | undefined) => made(['unplugArchive', folder], () => on.unplugArchive(folder)),
      unplug: (isAway: boolean) => made(['unplug', isAway], () => on.unplug(isAway)),
      /** What a deletion takes out of the index, and that nothing of it was found any more. */
      forget: (area: string, numbers: number[]) => { move(name, 'forget', area, numbers); return on.forget(area, numbers); },
      proven: (area: string, numbers: number[]) => { move(name, 'proven', area, numbers); return on.proven(area, numbers); },
      ageIndex: () => made(['ageIndex'], () => on.ageIndex()),
      lose: (what: Parameters<typeof on.lose>[0]) => made(['lose', what], () => on.lose(what)),
      /** The area's last file is damaged in one line or as a whole, may not be opened, is gone, or lies there as it was one piece earlier. Or all of them are mended. */
      readsLess: (does: boolean | 'no word') => made(['readsLess', does], () => on.readsLess(does)),
      spoil: (area: string, how: Parameters<typeof on.spoil>[1], isOlder = false) => made(['spoil', isOlder ? `${area}, older` : area, how], () => on.spoil(area, how, isOlder)),
      ask: (area: string, question: unknown, asks?: Parameters<typeof on.ask>[2]) => { move(name, 'ask', area, question, ...asks ? [asks] : []); return answered(on.ask(area, question, asks)); },
      /** An agent types `records` in the conversation with these names, in that zone. */
      records: (conversations: Parameters<typeof on.records>[0], question: object, zone?: string) => { move(name, 'records', conversations, question, ...zone ? [zone] : []); return answered(on.records(conversations, question, zone)); },
      /** The person types a word that is only theirs, and what it asks for. */
      opens: (...given: Parameters<typeof on.opens>) => { move(name, 'opens', ...given); return answered(on.opens(...given)); },
      /** The person says yes to all that the cards newly give. */
      allows: () => { move(name, 'allows'); return answered(on.opens('open', ['the passphrase', 'the passphrase'])); },
      /** Somebody types this line after `records`. */
      types: (...given: Parameters<typeof on.types>) => { move(name, 'types', ...given); return answered(on.types(...given)); },
      /** A file lies on this computer, for `records` to read. */
      lays: (path: string, text: string) => made(['lays', path, text], () => on.lays(path, text)),
      laidDown: on.laidDown,
      /** Whoever waited at a terminal, for which `opens` was given a null, types this now. */
      typesNow: (text: string) => made(['typesNow', text], () => on.typesNow(text)),
      given: on.given,
      entries: on.entries,
      card: (file: string, said: object) => made(['card', file, said], () => on.card(file, said)),
      /** The card's file is gone, as for a moment while somebody replaces it. */
      uncard: (file: string) => made(['uncard', file], () => on.uncard(file)),
      /** The card's file, cut off in the middle. */
      tear: (file: string) => made(['tear', file], () => on.card(file, undefined)),
      /** The computer's clock is set to this moment. No time passes. */
      set: (to: string) => made(['set', to], () => on.set(to)),
      /** The program fails over its next line. The seed says how it dies, unless somebody does. */
      kill: (program: string, how: Fate = (['before', 'done', 'after'] as const)[chance.bytes(1)[0]! % 3]) => made(['kill', program, how], () => on.kill(program, how)),
      /** A fault in the program over its next lines that hold `about`, after `later` of them went well. */
      fault: (program: string, about = '', times: number | 'always' = 1, later?: number) => made(['fault', program, about, times, ...later ? [later] : []], () => on.fault(program, about, times, later)),
      mend: () => made(['mend'], on.mend),
      failStart: (program: string, times = 1) => made(['failStart', program, times], () => on.failStart(program, times)),
      /** The program stands still at its next start or line, until it is released. */
      hold: (program: string) => made(['hold', program], () => on.hold(program)),
      release: (program: string) => made(['release', program], () => on.release(program)),
    }] as const;
  }));
  const on = (name: string) => moves.get(name)!;

  const world = {
    journal,
    answers,
    on,
    saves: (): Saved => ({ at: [...moves.values()][0]!.now(), computers: Object.fromEntries([...moves].map(([name, one]) => [name, one.saves()])) }),
    /** So many seconds pass, for every computer. */
    pass: async (seconds: number) => {
      move('', 'pass', seconds);
      await time.pass(seconds * 1000, rest);
      await rest();
    },
    /** All computers sleep for so many seconds, and no program does anything. */
    skip: async (seconds: number) => {
      move('', 'skip', seconds);
      time.skip(seconds * 1000);
      await rest();
    },
    /** So many days go by. All sleep but for the last two hours, for before them each minute would be like the one after it. */
    days: async (many: number) => {
      await world.skip((many * 24 - 2) * 60 * 60);
      await world.pass(2 * 60 * 60);
    },
    /** So many seconds of which all sleep but for the first and the last two hours, for what counts beats needs them to go by. */
    quiet: async (seconds: number) => {
      await world.pass(2 * 60 * 60);
      await world.skip(seconds - 4 * 60 * 60);
      await world.pass(2 * 60 * 60);
    },
    play: async (what: Move[]) => {
      for (const [name, does, ...given] of what) await (((name ? on(name) : world) as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[does]!)(...given);
    },
  };
  await world.play(first);
  for (const one of moves.values()) one.open();
  await rest();
  return world;
}
