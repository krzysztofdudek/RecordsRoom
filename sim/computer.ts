import type { Clock } from '../src/both/time/ports/clock.ts';
import { signOf } from '../src/both/areas/offers.ts';
import { written, type Thing, type WriterLine } from '../src/both/line/offers.ts';
import { makeReader } from '../src/store/app/reader.ts';
import { makeStore } from '../src/store/app/store.ts';
import { makeWriter } from '../src/store/app/writer.ts';
import { lineLog, starting } from '../src/store/doors/lines.ts';
import { cardsOf } from './ports/both/areas/card-files.ts';
import { keptLog } from './ports/both/faults/log.ts';
import { helpersOf, type Fate, type Start } from './ports/both/line/helper-lines.ts';
import { placesOn } from './ports/store/records/places.ts';
import { emptyDisk, notFull, recordsOn, type Disk } from './ports/store/records/records.ts';
import { registerOn } from './ports/store/records/register.ts';

export type Computer = { cards: Record<string, unknown> };
type Fault = { name: string; about: string; times: number | 'always' };

/** One computer: its disk, its programs, and what may go wrong with each of them. */
export function openComputer(name: string, { cards }: Computer, clock: Clock & { set(to: string): void }, stir: () => void) {
  const files = { ...cards };
  const [log, life]: string[][] = [[], []];
  const disk = emptyDisk();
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
      // The one before is gone, and the system gave up what it held.
      disk.held = false;
      const writer = await makeWriter({ clock, cards: cardsOf(files, name), records: recordsOn(disk), register: registerOn(disk), places: placesOn(disk), tell: (told) => say(written({ told })) });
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
    bring: async (things: Thing[], from = name) => (await opened()).bring(from, things),
    /** The pieces of an area, as they lie on the disk. */
    held: (area: string) => (disk.areas.get(signOf(area)) ?? []).flatMap((part) => part.pieces.map((piece) => ({ ...piece, week: part.week, part: part.part, packed: part.packed, damaged: part.damaged }))),
    places: () => Object.fromEntries(disk.places.of),
    fill: (what: keyof Disk['full'], times: number) => { disk.full[what] = times; },
    lose: (what: 'register' | 'places') => {
      if (what === 'register') disk.registers.clear();
      else disk.places = { of: new Map(), upTo: new Map() };
    },
    /** What can happen to the last file of an area on the disk, while the writer is not there or does not look. */
    spoil: (area: string, how: 'a line' | 'whole' | 'shut' | 'mended' | 'gone' | 'older') => {
      const parts = disk.areas.get(signOf(area))!;
      if (how === 'gone') parts.pop();
      else if (how === 'older') parts.at(-1)!.pieces.pop();
      else if (how === 'mended') for (const part of parts) part.damaged = undefined;
      else parts.at(-1)!.damaged = how;
    },
    ask: async (area: string, question: unknown) => (await opened()).ask(name, area, question),
    card: (file: string, said: unknown) => {
      files[file] = said;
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
