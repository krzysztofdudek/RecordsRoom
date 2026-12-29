import { spawn, type ChildProcess } from 'node:child_process';
import { areaOf } from '../../../areas/offers.ts';
import type { Log } from '../../../faults/offers.ts';
import { ENDED, written, type Told } from '../../domain/lines.ts';
import { talk } from '../../domain/talk.ts';
import type { Helper, HelperLines } from '../../ports/helper-lines.ts';

type Run = {
  program?: ChildProcess;
  talking: ReturnType<typeof talk>;
  /** Lines for a program that waits for the one before to be gone. */
  held: string[];
  exited: Promise<void>;
  ended: PromiseWithResolvers<typeof ENDED>;
  spoke: PromiseWithResolvers<void>;
};

/** What Node writes beside the lines is thrown away, for it may quote a file, and other accounts may read the log. */
function helper(start: () => ChildProcess, log: Log, hear?: (said: Told) => void) {
  let run: Run | undefined;
  let gone = Promise.resolve();
  let asked = 0;
  const over = (mine: Run, byItself: boolean) => {
    if (run !== mine) return;
    run = undefined;
    gone = mine.exited;
    mine.talking.over();
    mine.ended.resolve(ENDED);
    if (byItself) log.say('a helper ended');
  };
  const launch = (mine: Run) => {
    let program: ChildProcess;
    try {
      program = start();
    } catch {
      // It could not be started.
      return over(mine, true);
    }
    const kill = () => { program.kill('SIGKILL'); };
    mine.program = program;
    mine.exited = new Promise((done) => { program.once('exit', () => done()); program.once('error', () => done()); });
    program.once('error', () => over(mine, true));
    // Not `exit`: its last answer may still lie in the pipe then.
    program.once('close', () => over(mine, true));
    program.stdout?.on('data', (bytes) => mine.talking.take(bytes)).on('end', kill).on('error', kill);
    program.stdin?.on('error', () => { /* it has ended, and `close` answers whoever waits */ });
    for (const line of mine.held.splice(0)) program.stdin?.write(line);
  };
  const begin = () => {
    if (run) return run;
    const mine: Run = run = { talking: talk(hear && ((said) => { mine.spoke.resolve(); hear(said); }), () => mine.program?.kill('SIGKILL'), log), held: [], exited: gone, ended: Promise.withResolvers(), spoke: Promise.withResolvers() };
    void gone.then(() => { if (run === mine) launch(mine); });
    return mine;
  };
  return {
    begin,
    spoken: () => begin().spoke.promise,
    ask: (line: unknown) => new Promise<unknown>((resolve) => {
      // Written first: what cannot be written fails here, before anybody waits for it.
      const n = ++asked;
      const text = written({ n, ask: line });
      const mine = begin();
      mine.talking.await(n, resolve);
      if (mine.program) mine.program.stdin?.write(text);
      else mine.held.push(text);
    }),
    end: () => {
      const mine = run;
      if (!mine) return;
      mine.program?.kill('SIGKILL');
      over(mine, false);
    },
  };
}

/** `home` is that of the person, below which each program finds its files. */
export function pipes(programs: string, home: string, log: Log, node: string = process.execPath): HelperLines {
  const start = (name: string, more: Record<string, string> = {}) => () => spawn(node, [`${programs}/${name}.ts`, home], { env: { ...process.env, ...more }, stdio: ['pipe', 'pipe', 'ignore'] });
  let hear = (_said: Told) => {};
  const writer = helper(start('writer'), log, (said) => hear(said));
  const readers = new Map<string, Helper>();
  return {
    writer,
    lists: helper(start('lists'), log),
    /** The area goes in the environment, because every account can see how a program was called. */
    reader: (leave, seat = 0) => {
      const area = areaOf(leave);
      const one = JSON.stringify([area, seat]);
      const reader = readers.get(one) ?? helper(start('reader', { AREA: area }), log);
      readers.set(one, reader);
      return reader;
    },
    told: (listen) => new Promise((heard) => {
      hear = (said) => { listen(said); heard(undefined); };
      void writer.begin().ended.promise.then(heard);
    }),
  };
}
