// What brings the conversations of a Mac, as launchd keeps it.
import { rmSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { must, run, Stop } from '../run.ts';

const AGENTS = 'Library/LaunchAgents';
const DOMAIN = `gui/${userInfo().uid}`;
const at = (unit: string) => `${DOMAIN}/${unit.replace('.plist', '')}`;
const loaded = (unit: string) => run('launchctl', 'print', at(unit));

/** launchd says that it ended before it has. */
async function end(unit: string) {
  if (loaded(unit).ok) must('launchctl', 'bootout', at(unit));
  for (let n = 0; n < 100 && loaded(unit).ok; n++) await sleep(250);
  if (loaded(unit).ok) throw new Stop(`launchd does not end this: ${at(unit)}`);
}

export const macos = {
  store: undefined,
  taker: 'records-room-taker.plist',
  folder: AGENTS,
  release: 'macos',
  log: (unit: string) => `cat ~/Library/Logs/${unit.replace('.plist', '.log')}`,
  async ready(own: string): Promise<{ not?: string; but?: string }> {
    if (!run('launchctl', 'print', DOMAIN).ok) return { not: 'launchd starts programs only for somebody who is signed in at the screen of this Mac. Sign in there, and type this again.' };
    // No deletion reaches the copies of Time Machine.
    const isKeptOut = run('tmutil', 'addexclusion', own).ok;
    return { but: `It starts when you sign in.${isKeptOut ? '' : ` Time Machine copies ${own}, and this did not stop it: tmutil addexclusion ${own}`}` };
  },
  load: (_units: string[]) => {},
  /** launchd reads the file only when it takes it in. */
  async restart(unit: string) {
    await end(unit);
    must('launchctl', 'bootstrap', DOMAIN, join(homedir(), AGENTS, unit));
  },
  /** It starts whatever lies in that folder at the next sign-in, so the file goes too. */
  async drop(units: string[]) {
    for (const unit of units) {
      await end(unit);
      rmSync(join(homedir(), AGENTS, unit));
    }
  },
  forget: (): string | undefined => undefined,
  pidOf: (unit: string) => Number(/^\s*pid = (\d+)$/m.exec(loaded(unit).said)?.[1] ?? 0),
  programOf: (pid: number) => /^n(.*)$/m.exec(run('lsof', '-a', '-p', `${pid}`, '-d', 'txt', '-Fn').said)?.[1] ?? '',
  againOf: (_unit: string) => 0,
};
