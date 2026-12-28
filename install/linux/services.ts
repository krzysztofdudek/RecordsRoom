// The services as systemd keeps them.
import { readlinkSync } from 'node:fs';
import { userInfo } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { must, run } from '../run.ts';

const shown = (unit: string, what: string) => run('systemctl', '--user', 'show', `--property=${what}`, '--value', unit).said;
const name = () => userInfo().username;
const lingers = () => run('loginctl', 'show-user', name(), '--property=Linger').said.endsWith('=yes');
const speaks = () => run('systemctl', '--user', 'show-environment').ok;

export const linux = {
  store: 'records-room.service',
  taker: 'records-room-taker.service',
  folder: '.config/systemd/user',
  release: 'linux',
  log: (unit: string) => `journalctl --user --unit ${unit}`,
  /** `not`: why no service can be started here now. `but`: what the person has to know of when they start. */
  async ready(): Promise<{ not?: string; but?: string }> {
    const leave = `Somebody with an administrator's rights types: loginctl enable-linger ${name()}`;
    if (!lingers()) run('loginctl', 'enable-linger', name());
    // The services of an account that has just been let do so need a moment until they can be spoken to.
    for (let n = 0; n < 40 && !speaks(); n++) await sleep(250);
    if (!speaks()) return { not: `systemd here does not answer to this account while nobody is signed in.\n${leave}` };
    return lingers() ? {} : { but: `It starts when you sign in, and not with the computer, because this computer does not let you decide that.\n${leave}` };
  },
  /** Takes their files as they are now, and has them start with the computer. */
  load(units: string[]) {
    must('systemctl', '--user', 'daemon-reload');
    must('systemctl', '--user', '--quiet', 'enable', ...units);
  },
  restart: async (unit: string) => must('systemctl', '--user', 'restart', unit),
  /** Ends them until the computer starts again, or somebody starts them. */
  end: async (units: string[]) => must('systemctl', '--user', 'stop', ...units),
  /** Ends them for good. */
  drop: async (units: string[]) => must('systemctl', '--user', '--quiet', 'disable', '--now', ...units),
  /** Gives what the person has to know of when they are gone. */
  forget(): string | undefined {
    run('systemctl', '--user', 'daemon-reload');
    return lingers() ? `Services of ${name()} still start with this computer when nobody is signed in. If no other program needs that: loginctl disable-linger ${name()}` : undefined;
  },
  bringLog: (_unit: string) => {},
  pidOf: (unit: string) => Number(shown(unit, 'MainPID')),
  programOf: (pid: number) => readlinkSync(`/proc/${pid}/exe`),
  /** How often it ended by itself and was started again. */
  againOf: (unit: string) => Number(shown(unit, 'NRestarts')),
};
