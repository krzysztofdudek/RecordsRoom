import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG, homeOf } from './home.ts';

/** Its writer ends by itself when the store is gone, and says so to nobody. Until then it holds the folder. */
async function writerGone(archive: string) {
  const setting = join(homeOf(archive), CONFIG, 'archive.txt');
  const place = existsSync(setting) ? readFileSync(setting, 'utf8').trim() : archive;
  // A store that found no archive has started none.
  while (existsSync(`${place}/writer.sqlite`)) {
    const file = new DatabaseSync(`${place}/writer.sqlite`);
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

/** The shipped store on a port that the system gives, for the archive that lies here in the person's home. `log` is what the system's own log would hold, and `first` is run before its own code. `from`: the folder of a release. */
export async function startedStore(archive: string, first = '', from = '.') {
  const program = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(ENDS_WITH_US + first)}`, `${from}/src/store/programs/store.ts`, homeOf(archive), '0'], { env: { ...process.env, HOME: homeOf(archive) }, stdio: ['pipe', 'ignore', 'pipe'] });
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
      await writerGone(archive);
    },
  };
}
