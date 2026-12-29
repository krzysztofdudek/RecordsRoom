import { areaOf } from '../../../../src/both/areas/offers.ts';
import type { Log } from '../../../../src/both/faults/ports/log.ts';
import { ENDED, LONGEST, linesOf, written, type Told } from '../../../../src/both/line/domain/lines.ts';
import { talk } from '../../../../src/both/line/domain/talk.ts';
import type { Helper, HelperLines } from '../../../../src/both/line/ports/helper-lines.ts';

/** A line as text in, a line as text out, or `ENDED` when the program died over it. */
export type Program = (line: string) => Promise<string>;
export type Start = (say: (text: string) => void) => Promise<Program | typeof ENDED>;
export type Programs = { writer: Start; lists: Start; reader(area: string): Start };
/**
 * How a program fails over a line. `before`: it dies with the line untouched. `done`: it does it, and dies without an
 * answer. `after`: it answers and then dies. The rest is what a real program can put in the pipe, and `mute` closes it.
 */
export type Fate = 'before' | 'done' | 'after' | 'half' | 'garbled' | 'stray' | 'long' | 'mute' | undefined;
/** `log` is the store's. */
export type Watch = { fate(name: string, line: string): Fate; log: Log; life: string[] };

function helper(name: string, start: Start, watch: Watch, hear?: (said: Told) => void) {
  type Run = { talking: ReturnType<typeof talk>; turn: Promise<Program | typeof ENDED | undefined>; ended: PromiseWithResolvers<typeof ENDED>; spoke: PromiseWithResolvers<void>; halved?: string };
  let run: Run | undefined;
  const over = (mine: Run, byItself: boolean) => {
    if (run !== mine) return;
    run = undefined;
    watch.life.push(`${name} ended`);
    mine.talking.over();
    mine.ended.resolve(ENDED);
    if (byItself) watch.log.say('a helper ended');
  };
  const say = (mine: Run) => (text: string) => mine.talking.take(Buffer.from(text));
  const begin = () => {
    if (run) return run;
    watch.life.push(`${name} started`);
    const mine: Run = run = { talking: talk(hear && ((said) => { mine.spoke.resolve(); hear(said); }), () => over(mine, true), watch.log), turn: Promise.resolve(undefined), ended: Promise.withResolvers(), spoke: Promise.withResolvers() };
    mine.turn = start(say(mine)).then((program) => {
      if (program === ENDED) over(mine, true);
      return program;
    });
    return mine;
  };
  /** One line at a time, as a program reads them. */
  const give = (mine: Run, text: string) => {
    mine.turn = mine.turn.then(async (program) => {
      if (run !== mine || typeof program !== 'function') return program;
      const fate = watch.fate(name, text);
      if (fate === 'before') return void over(mine, true);
      // A program's door takes no line that is too long.
      if (!linesOf()(Buffer.from(text))) {
        say(mine)(written({ log: 'a call failed' }));
        return void over(mine, true);
      }
      const answer = await program(text);
      if (run !== mine) return program;
      if (answer === ENDED || fate === 'done' || fate === 'mute') return void over(mine, true);
      // After what a helper may not say come good answers, apart: a store that passes it over shows that at once.
      if (fate === 'half') say(mine)((mine.halved = answer).slice(0, answer.length / 2));
      else if (fate === 'garbled') { say(mine)('no JSON\n'); say(mine)(answer); }
      else if (fate === 'long') say(mine)(' '.repeat(LONGEST + 1) + answer);
      else say(mine)(fate === 'stray' ? answer + answer : answer);
      if (mine.halved && fate !== 'half') say(mine)(mine.halved + answer);
      if (fate === 'after') over(mine, true);
      return program;
    });
  };
  let asked = 0;
  return {
    begin,
    spoken: () => begin().spoke.promise,
    ask: (line: unknown) => new Promise<unknown>((done) => {
      const n = ++asked;
      const text = written({ n, ask: line });
      const mine = begin();
      mine.talking.await(n, done);
      give(mine, text);
    }),
    end: () => { if (run) over(run, false); },
  };
}

/** The store's own programs in this process. Each start is a new one, and `life` says when one started and ended. */
export function helpersOf(programs: Programs, watch: Watch): HelperLines {
  let hear = (_said: Told) => {};
  const writer = helper('writer', programs.writer, watch, (said) => hear(said));
  const readers = new Map<string, Helper>();
  return {
    writer,
    lists: helper('lists', programs.lists, watch),
    reader: (leave, seat = 0) => {
      const area = areaOf(leave);
      const name = `reader ${area}${seat ? ` ${seat + 1}` : ''}`;
      const reader = readers.get(name) ?? helper(name, programs.reader(area), watch);
      readers.set(name, reader);
      return reader;
    },
    told: (listen) => new Promise((heard) => {
      hear = (said) => { listen(said); heard(undefined); };
      void writer.begin().ended.promise.then(heard);
    }),
  };
}
