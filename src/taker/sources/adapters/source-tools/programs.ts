import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { fromJson } from '../../../../both/json.ts';
import { linesOf, written } from '../../../../both/line/offers.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import { isOnlyOf, toolFrom } from '../../domain/offered.ts';
import type { SourceTools, Tool } from '../../ports/source-tools.ts';

/** A tool that says nothing for so long hangs. */
const HANGS = 60_000;
/** Where a tool finds the programs of the system by their names. */
const SYSTEM = '/usr/local/bin:/usr/bin:/bin';
/** Another tool of this computer that is asked once: without a shell, and with the same two names and no more as one that stays. It starts in the person's home. What it writes beside is thrown away, for it may quote an answer. Gives how it ended and all that it printed. Without a code it did not start, took more than a minute or printed more than `most` bytes. */
export function printed(program: string, given: string[], home: string, most: number, clock: Clock): Promise<{ code: number | null; said: string }> {
  return new Promise((done) => {
    const child = spawn(program, given, { cwd: home, stdio: ['ignore', 'pipe', 'ignore'], env: { HOME: home, PATH: SYSTEM } });
    const parts: Uint8Array[] = [];
    let size = 0;
    const stop = () => { child.kill('SIGKILL'); child.stdout.destroy(); over(null); };
    const waits = clock.later(HANGS, stop);
    const over = (code: number | null) => {
      waits();
      done({ code, said: code === 0 ? Buffer.concat(parts).toString() : '' });
    };
    child.once('error', () => over(null)).once('close', over);
    child.stdout.on('data', (bytes: Uint8Array) => {
      size += bytes.length;
      if (size > most) stop();
      else parts.push(bytes);
    });
  });
}

/** `say` gives the answer to a line, or `broken`. */
type Run = { say(line: string): Promise<unknown>; end(): void };

/** Without a shell, and with nothing but what stands in its own file, the home of the person and where the programs of the system lie. `gone` is called once, as soon as nothing more comes from it. */
function started([program, ...given]: [string, ...string[]], clock: Clock, gone: () => void): Run {
  // What it writes beside its answers is thrown away, for it may quote a thing, and other accounts may read the log.
  const child = spawn(program, given, { stdio: ['pipe', 'pipe', 'ignore'], env: { HOME: homedir(), PATH: SYSTEM } });
  const read = linesOf();
  let answer: ((said: unknown) => void) | undefined;
  const over = () => {
    child.kill('SIGKILL');
    gone();
    answer?.('broken');
    answer = undefined;
  };
  child.once('error', over).once('close', over);
  child.stdin.on('error', () => { /* it has ended, and `close` answers whoever waits */ });
  child.stdout.on('error', over).on('data', (bytes: Uint8Array) => {
    const lines = read(bytes);
    if (lines?.length === 0) return;
    const said = lines?.length === 1 ? fromJson(lines[0]!) : undefined;
    // Nobody asked, or nobody can tell what it answers.
    if (said === undefined || !answer) return over();
    const heard = answer;
    answer = undefined;
    heard(said);
  });
  return {
    say: async (line) => {
      const said = new Promise<unknown>((hear) => { answer = hear; });
      child.stdin.write(line);
      const waits = clock.later(HANGS, over);
      try {
        return await said;
      } finally {
        waits();
      }
    },
    end: () => {
      gone();
      child.stdin.end();
      child.once('close', clock.later(HANGS, over));
    },
  };
}

/** `folder` holds the files that the tools put down. */
export function toolsIn(folder: string, clock: Clock): SourceTools {
  const ways = new Map<string, [string, ...string[]]>();
  const running = new Map<string, Run>();
  const namesIn = async () => {
    try {
      return isOnlyOf(process.getuid!(), await stat(folder)) ? await readdir(folder) : 'not ours';
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return [];
    }
  };
  /** Whether nobody else may have written this file. The programs of the system belong to its own account. */
  const isSafe = async (path: string) => {
    try {
      const facts = await stat(path);
      return !facts.isFile() || [process.getuid!(), 0].some((account) => isOnlyOf(account, facts));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return true;
    }
  };
  const toolAt = async (path: string) => {
    try {
      const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
      try {
        const facts = await file.stat();
        const tool = facts.isFile() && isOnlyOf(process.getuid!(), facts) ? toolFrom(fromJson(await file.readFile('utf8'))) : undefined;
        // What stands behind the program may be the script that it runs.
        for (const one of tool?.start ?? []) if (one.startsWith('/') && !await isSafe(one)) return undefined;
        return tool;
      } finally {
        await file.close();
      }
    } catch (error) {
      if (!(error as NodeJS.ErrnoException).code) throw error;
      // It may not be opened, or has just gone. Either way it is counted as one that cannot be read.
      return undefined;
    }
  };
  return {
    all: async () => {
      const tools: Tool[] = [];
      let unread = 0;
      const names = await namesIn();
      if (names === 'not ours') return { tools, unread: 1 };
      for (const file of names.filter((one) => one.endsWith('.json')).toSorted()) {
        const tool = await toolAt(`${folder}/${file}`);
        const name = file.slice(0, -'.json'.length);
        if (!tool) {
          unread += 1;
          continue;
        }
        ways.set(name, tool.start);
        tools.push({ name, older: tool.older, ...tool.called === undefined ? {} : { called: tool.called } });
      }
      return { tools, unread };
    },
    ask: async (tool, call) => {
      const way = ways.get(tool);
      if (!way) return 'broken';
      let run = running.get(tool);
      if (!run) {
        const fresh: Run = started(way, clock, () => { if (running.get(tool) === fresh) running.delete(tool); });
        running.set(tool, run = fresh);
      }
      return run.say(written(call));
    },
    end: async () => { for (const run of [...running.values()]) run.end(); },
  };
}
