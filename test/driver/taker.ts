import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A taker that notes nothing for so long hangs. */
const HANGS_MS = 15_000;
/** Its input ends with the program that started it, also when that one is killed. */
const ENDS_WITH_US = "process.stdin.on('close', () => process.exit()).resume();";

/** With these it holds the 160 MB that it may take. Without the first Node lets three times 16 MB of dead texts lie, without the second it lets its memory grow fourfold before it tidies up, and without the third the system keeps what each thread gave back. */
const SMALL = { args: ['--max-semi-space-size=1', '--max-old-space-size=192'], env: { MALLOC_ARENA_MAX: '1' } };

/** Its minute lasts no longer than so many milliseconds. It brings nothing new before the cards have stood for one. */
const quickOf = (minute: number) => `const { setTimeout: later } = globalThis; globalThis.setTimeout = (does, ms, ...more) => later(does, ms === 60000 ? ${minute} : ms, ...more);`;

/** The shipped taker of the person whose home this is. Its store is looked for at this port. `first` is run before its own code. */
export function startedTaker(home: string, port: number, minute?: number, first = '') {
  const path = join(home, '.local/share/records-room/note.json');
  const text = () => existsSync(path) ? readFileSync(path, 'utf8') : '';
  const before = text();
  const program = spawn(process.execPath, [...SMALL.args, '--import', `data:text/javascript,${encodeURIComponent(`${minute === undefined ? '' : quickOf(minute)}${ENDS_WITH_US}${first}`)}`, 'src/taker/programs/taker.ts', home, '127.0.0.1', `${port}`], { env: { ...process.env, ...SMALL.env }, stdio: ['pipe', 'ignore', 'pipe'] });
  let log = '';
  program.stderr!.setEncoding('utf8').on('data', (part) => { log += part; });
  const gone = once(program, 'close');
  let ended = false;
  void gone.then(() => { ended = true; });
  return {
    pid: program.pid!,
    /** It ended by itself, with this code. */
    ends: async (within = HANGS_MS) => {
      const hangs = setTimeout(() => program.kill('SIGKILL'), within);
      const [code] = await gone as [number | null];
      clearTimeout(hangs);
      return code;
    },
    /** What it wrote into its log until it ended, without the two lines in which Node warns of its own database. */
    log: async () => { await gone; return log.replace(/^\(.*\n/gm, ''); },
    /** What it notes at the end of its first look, or of the first one at which its note is like this. */
    noted: async (within = HANGS_MS, like: (note: Record<string, unknown>) => boolean = () => true) => {
      const hangs = performance.now() + within;
      while (text() === before || !like(JSON.parse(text()))) {
        if (ended || performance.now() > hangs) throw new Error(`the taker noted nothing: ${log}`);
        await new Promise((done) => { setTimeout(done, 5); });
      }
      return JSON.parse(text()) as Record<string, unknown>;
    },
    kill: async () => {
      program.kill('SIGKILL');
      await gone;
    },
  };
}
