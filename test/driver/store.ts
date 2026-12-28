import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';

/** Its writer ends by itself when the store is gone, and says so to nobody. Until then it holds the folder. */
async function writerGone(folder: string) {
  for (;;) {
    const file = new DatabaseSync(`${folder}/writer.sqlite`);
    try {
      return file.exec('begin exclusive');
    } catch {
      await new Promise((done) => { setTimeout(done, 5); });
    } finally {
      file.close();
    }
  }
}

/** A store that says nothing for so long hangs. It is ended, for a file of tests that waits for its start has no limit of its own. */
const HANGS_MS = 15_000;

/** Its input ends with the program that started it, also when that one is killed. */
const ENDS_WITH_US = "process.stdin.on('close', () => process.exit()).resume();";

/** Run before its own code, it leaves out the second for which the store waits after a delivery until it makes its index. */
export const INDEXES_AT_ONCE = 'const { setTimeout: after } = globalThis; globalThis.setTimeout = (does, ms, ...more) => after(does, ms === 1000 ? 0 : ms, ...more);';

/** The shipped store on a port that the system gives, with its folder as the person's home. `log` is what the system's own log would hold, and `first` is run before its own code. */
export async function startedStore(folder: string, first = '') {
  const program = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(ENDS_WITH_US + first)}`, 'src/store/programs/store.ts', folder, '0'], { env: { ...process.env, HOME: folder }, stdio: ['pipe', 'ignore', 'pipe'] });
  const log: string[] = [];
  const lines = createInterface({ input: program.stderr! }).on('line', (line) => { log.push(line); });
  const gone = once(program, 'close');
  let hung = false;
  const hangs = setTimeout(() => {
    hung = true;
    program.kill('SIGKILL');
  }, HANGS_MS);
  await Promise.race([once(lines, 'line'), gone]);
  clearTimeout(hangs);
  if (hung) throw new Error('the store said nothing');
  return {
    log,
    /** What the store takes for the time. */
    now: () => new Date().toISOString(),
    pid: program.pid!,
    port: Number(log[0]?.split(' ')[1]),
    kill: async () => {
      program.kill('SIGKILL');
      await gone;
      await writerGone(folder);
    },
  };
}
