import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

/** A shipped program, started as the store starts it: lines in, lines out. `limit` is the biggest file it may write, in kilobytes, as only bash counts them everywhere. */
export function started(path: string, folder: string, { env = {}, limit }: { env?: Record<string, string>; limit?: number } = {}) {
  const command = limit === undefined ? [process.execPath, path, folder] : ['bash', '-c', `ulimit -f ${limit}; exec "$0" "$@"`, process.execPath, path, folder];
  const program = spawn(command[0]!, command.slice(1), { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: program.stdout! })[Symbol.asyncIterator]();
  const gone = once(program, 'close');
  program.stdin!.on('error', () => { /* it has ended, and `next` says so */ });
  return {
    say: (line: object) => { program.stdin!.write(`${JSON.stringify(line)}\n`); },
    /** The next line it says, or nothing when it ended. */
    next: async () => (await lines.next()).value as string | undefined,
    kill: async () => {
      program.kill('SIGKILL');
      await gone;
    },
  };
}
