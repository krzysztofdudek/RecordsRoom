import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Caller } from '../../ports/caller.ts';

/** What T3 and Claude Code tell a command that they start. The thread comes first, for a conversation that T3 runs goes on there. */
const NAMED = [['t3', 'T3CODE_THREAD_ID'], ['claude-code', 'CLAUDE_CODE_SESSION_ID']] as const;
const AGENTS = /^(claude|codex|copilot|opencode|cursor-agent)\b/i;

/** `told` is what this program was started with, and `pid` its own number. */
export const callerOf = (told: Record<string, string | undefined>, pid: number): Caller => ({
  who: async () => {
    const conversations = NAMED.flatMap(([source, name]) => told[name] ? [{ source, place: told[name] }] : []);
    if (conversations.length) return { conversations };
    if (told.CLAUDECODE) return 'an agent';
    const { stdout } = await promisify(execFile)('ps', ['-A', '-o', 'pid=,ppid=,comm=']);
    const all = new Map(stdout.split('\n').flatMap((line) => {
      const [, one, above, name] = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line) ?? [];
      return one === undefined ? [] : [[Number(one), { above: Number(above), name: name!.split('/').at(-1)! }] as const];
    }));
    const passed = new Set<number>();
    for (let one = all.get(pid)?.above; one !== undefined && !passed.has(one); one = all.get(one)?.above) {
      passed.add(one);
      if (AGENTS.test(all.get(one)?.name ?? '')) return 'an agent';
    }
    return "nobody's";
  },
});
/** This program itself, as whoever types started it. */
export const callerHere = () => callerOf(process.env, process.pid);
