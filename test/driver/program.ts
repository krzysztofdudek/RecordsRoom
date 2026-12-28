import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { createInterface } from 'node:readline';

/** Run before a program's own code, it has the clock stand so many days ahead there. */
export const aheadBy = (days: number) => `const { now } = Date; Date.now = () => now() + ${days * 24 * 60 * 60_000}; globalThis.Date = new Proxy(Date, { construct: (of, given) => new of(...given.length ? given : [of.now()]) });`;

/** A port that nobody has now. */
export async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}

/** A shipped program, started as the store starts it, with its folder as the person's home: lines in, lines out. `limit` is the biggest file it may write, in kilobytes, as only bash counts them everywhere. `more` stands behind the folder. */
export function started(path: string, folder: string, { env = {}, limit, more = [] }: { env?: Record<string, string>; limit?: number; more?: string[] } = {}) {
  const command = limit === undefined ? [process.execPath, path, folder, ...more] : ['bash', '-c', `ulimit -f ${limit}; exec "$0" "$@"`, process.execPath, path, folder, ...more];
  const program = spawn(command[0]!, command.slice(1), { env: { ...process.env, HOME: folder, ...env }, stdio: ['pipe', 'pipe', 'ignore'] });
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

/** As the store asks a reader for an agent on kestrel. */
export const asks = (area: string, question: object) => ({ area, computer: 'kestrel', card: { name: area, agents_on: ['kestrel'], read_by: ['kestrel'], sources: [] }, conversations: [{ source: 'claude-code', place: 'audit' }], zone: 'Europe/Berlin', day: '2026-12-15', question, standing: { since: '2026-12-15T08:00:00.000Z', bringers: [] } });
