import type { Clock } from '../src/both/time/ports/clock.ts';
import { written, type Thing, type WriterLine } from '../src/both/line/offers.ts';
import { makeReader } from '../src/store/app/reader.ts';
import { makeStore } from '../src/store/app/store.ts';
import { makeWriter } from '../src/store/app/writer.ts';
import { lineLog, starting } from '../src/store/doors/lines.ts';
import { cardsOf } from './ports/both/areas/card-files.ts';
import { keptLog } from './ports/both/faults/log.ts';
import { helpersOf, type Fate, type Start } from './ports/both/line/helper-lines.ts';

export type Computer = { cards: Record<string, unknown> };
type Fault = { name: string; about: string; times: number | 'always' };

/** One computer: its disk, its programs, and what may go wrong with each of them. */
export function openComputer(name: string, { cards }: Computer, clock: Clock & { set(to: string): void }, stir: () => void) {
  const files = { ...cards };
  const [log, life]: string[][] = [[], []];
  const kills = new Map<string, Fate>();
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
      const writer = makeWriter({ cards: cardsOf(files, name), tell: (told) => say(written({ told })) });
      await writer({ do: 'look' });
      return (line) => writer(line as WriterLine);
    }),
    reader: (area) => startOf(`reader ${area}`, async () => makeReader(area)),
  }, {
    fate: (program) => {
      const fate = kills.get(program);
      kills.delete(program);
      return fate;
    },
    log: keptLog(log),
    life,
    stir,
  });
  let store: ReturnType<typeof makeStore> | undefined;
  const opened = () => store ??= makeStore({ clock, helpers });

  return {
    log,
    life,
    open: () => { void opened(); },
    bring: async (things: Thing[]) => (await opened()).bring(name, things),
    ask: async (area: string, question: unknown) => (await opened()).ask(name, area, question),
    card: (file: string, said: unknown) => {
      files[file] = said;
      void opened().then((one) => one.cardsChanged());
    },
    set: (to: string) => clock.set(to),
    kill: (program: string, how: Fate) => { kills.set(program, how); },
    fault: (program: string, about: string, times: number | 'always') => { faults.push({ name: program, about, times }); },
    mend: () => { faults = []; },
    failStart: (program: string, times: number) => { failing.set(program, times); },
    hold: (program: string) => {
      const hold = Promise.withResolvers<void>();
      holds.set(program, hold);
      held.set(program, hold);
    },
    release: (program: string) => held.get(program)?.resolve(),
  };
}
