import { openComputer, type Computer } from './computer.ts';
import type { Fate } from './ports/both/line/helper-lines.ts';
import type { Break } from './ports/both/line/store-line.ts';
import { seededChance } from './ports/both/time/chance.ts';
import { movedTime } from './ports/both/time/clock.ts';

export type World = { firstDay: string; seed: string; computers: Record<string, Computer> };
/** One move as the journal holds it: the computer, or '' for the world, the move and what it was given. */
export type Move = [string, string, ...unknown[]];
/** What somebody was told, once they were. */
export type Said = { said?: unknown };

/** The moves of `first` are made before any program starts. Each move is written into the journal, and the world has come to rest when it returns. */
export async function openWorld({ firstDay, seed, computers }: World, first: Move[] = []) {
  const chance = seededChance(seed);
  const time = movedTime();
  const journal: string[] = [];
  const answers: Said[] = [];
  let stirred = 0;
  /** At rest when no program has read or written for many turns. A turn is no promise, because the test runner keeps a book of each promise, and that took a third of the time of the tests. */
  const rest = () => new Promise<void>((done) => {
    let [seen, quiet] = [stirred, 0];
    const turn = () => {
      quiet = seen === stirred ? quiet + 1 : 0;
      seen = stirred;
      if (quiet < 100) queueMicrotask(turn);
      else done();
    };
    turn();
  });
  const move = (...what: Move) => { journal.push(JSON.stringify(what)); };
  const answered = async (answer: Promise<unknown>) => {
    const one: Said = {};
    answers.push(one);
    void answer.then((said) => {
      stirred += 1;
      one.said = said;
    });
    await rest();
    return one;
  };

  const moves = new Map(Object.entries(computers).map(([name, computer]) => {
    const on = openComputer(name, computer, time.clock(firstDay), seededChance(`${seed} ${name}`), () => { stirred += 1; });
    const made = async (what: unknown[], does: () => unknown) => {
      move(name, ...what as [string]);
      does();
      await rest();
    };
    return [name, {
      log: on.log,
      life: on.life,
      open: on.open,
      troubleOf: on.troubleOf,
      /** What the taker of this computer has and says, and a move of it or of the agent's program that it reads. */
      takers: on.taker,
      taker: <K extends keyof typeof on.taker.moves>(does: K, ...given: Parameters<typeof on.taker.moves[K]>) => made(['taker', does, ...given], () => (on.taker.moves[does] as (...all: typeof given) => unknown)(...given)),
      bring: (things: Parameters<typeof on.bring>[0], from?: string) => { move(name, 'bring', things, ...from ? [from] : []); return answered(on.bring(things, from)); },
      /** Its clock says this, or what the store's does. */
      beat: (from?: string, now?: string) => { move(name, 'beat', ...from ? [from, ...now ? [now] : []] : []); return answered(on.beat(from, now)); },
      /** A delivery over the network. `bring` hands it to the store behind the door. */
      send: (things: Parameters<typeof on.send>[0], from?: string) => { move(name, 'send', things, ...from ? [from] : []); return answered(on.send(things, from)); },
      breaks: (how: Break, from?: string) => made(['breaks', how, ...from ? [from] : []], () => on.breaks(how, from)),
      arrive: (from?: string) => made(['arrive', ...from ? [from] : []], () => on.arrive(from)),
      hangUp: (from?: string) => made(['hangUp', ...from ? [from] : []], () => on.hangUp(from)),
      knock: (times: number, from?: string) => made(['knock', times, ...from ? [from] : []], () => on.knock(times, from)),
      say: (knock: number, path: string, text?: string, length?: number) => { move(name, 'say', knock, path, ...text === undefined ? [] : [text, ...length ? [length] : []]); return answered(on.say(knock, path, text, length)); },
      comes: (knock: number, text: string) => made(['comes', knock, text], () => on.comes(knock, text)),
      knocks: on.knocks,
      ended: on.ended,
      joins: (computer: string, key?: string) => made(['joins', computer, ...key ? [key] : []], () => on.joins(computer, key)),
      takeBack: (computer: string) => made(['takeBack', computer], () => on.takeBack(computer)),
      held: on.held,
      places: on.places,
      /** So many writes of this kind fail, for the disk is full, or so many times a reader finds the index as it is while the writer puts a new one in its place. */
      fill: (what: Parameters<typeof on.fill>[0], times: number) => made(['fill', what, times], () => on.fill(what, times)),
      /** What a deletion takes out of the index, and that nothing of it was found any more. */
      forget: (area: string, numbers: number[]) => { move(name, 'forget', area, numbers); return on.forget(area, numbers); },
      proven: (area: string, numbers: number[]) => { move(name, 'proven', area, numbers); return on.proven(area, numbers); },
      lose: (what: Parameters<typeof on.lose>[0]) => made(['lose', what], () => on.lose(what)),
      /** The area's last file is damaged in one line or as a whole, may not be opened, is gone, or lies there as it was one piece earlier. Or all of them are mended. */
      spoil: (area: string, how: Parameters<typeof on.spoil>[1]) => made(['spoil', area, how], () => on.spoil(area, how)),
      ask: (area: string, question: unknown) => { move(name, 'ask', area, question); return answered(on.ask(area, question)); },
      card: (file: string, said: object) => made(['card', file, said], () => on.card(file, said)),
      /** The card's file is gone, as for a moment while somebody replaces it. */
      uncard: (file: string) => made(['uncard', file], () => on.uncard(file)),
      /** The card's file, cut off in the middle. */
      tear: (file: string) => made(['tear', file], () => on.card(file, undefined)),
      /** The computer's clock is set to this moment. No time passes. */
      set: (to: string) => made(['set', to], () => on.set(to)),
      /** The program fails over its next line. The seed says how it dies, unless somebody does. */
      kill: (program: string, how: Fate = (['before', 'done', 'after'] as const)[chance.bytes(1)[0]! % 3]) => made(['kill', program, how], () => on.kill(program, how)),
      /** A fault in the program over its next lines that hold `about`. */
      fault: (program: string, about = '', times: number | 'always' = 1) => made(['fault', program, about, times], () => on.fault(program, about, times)),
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
    /** So many seconds pass, for every computer. */
    pass: async (seconds: number) => {
      move('', 'pass', seconds);
      await time.pass(seconds * 1000, rest);
      await rest();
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
