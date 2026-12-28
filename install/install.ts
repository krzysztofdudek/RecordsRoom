// Puts a release on this computer, under the name of whoever types it. It asks nothing and needs no administrator.
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, hostname, userInfo } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { connect } from 'node:tls';

const home = homedir();
const OWN = join(home, '.local/share/records-room');
const LIB = join(home, '.local/lib/records-room');
/** The release that started last, and as which computer. It is written only once everything runs. */
const STARTED = join(LIB, 'started.json');
const COMMAND = join(home, '.local/bin/records');
const CARDS = join(home, '.config/areas');
const UNITS = join(home, '.config/systemd/user');
const [STORE, TAKER] = ['records-room.service', 'records-room-taker.service'];
const PORT = 7373;
/** How long a store may take until it answers. */
const READY_MS = 2 * 60_000;
/** A store that ended by itself so often ends the next time too. */
const TRIES = 3;
/** A program that breaks at its start is started again after five seconds, so one that stands so long after its start has not. */
const STEADY_MS = 2_000;
const MARK = '# The command of Records Room, written by its installer.';

const say = (...lines: string[]) => console.log(lines.join('\n'));
class Stop extends Error {}
const readIf = (path: string) => existsSync(path) ? readFileSync(path, 'utf8') : undefined;
/** Whether it had to be written. Nobody sees half of it. */
function put(path: string, text: string, mode = 0o600) {
  if (readIf(path) === text) return false;
  writeFileSync(`${path}.new`, text, { mode });
  renameSync(`${path}.new`, path);
  return true;
}
const folder = (path: string) => {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
};

const env: NodeJS.ProcessEnv = { XDG_RUNTIME_DIR: `/run/user/${process.getuid?.()}`, ...process.env };
const run = (program: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(program, args, { env, encoding: 'utf8' });
  return { ok: status === 0, said: `${stdout ?? ''}`.trim(), wrong: `${stderr ?? ''}`.trim() };
};
const systemctl = (...args: string[]) => run('systemctl', '--user', ...args);
const must = (...args: string[]) => {
  const { ok, wrong } = systemctl(...args);
  if (!ok) throw new Stop(`systemd did not do this: systemctl --user ${args.join(' ')}\n${wrong}`);
};
/** Whether this service runs, and out of this release. The link says nothing of that: an update that was cut has moved it already. */
function runsFrom(name: string, unit: string) {
  const pid = systemctl('show', '--property=MainPID', '--value', unit).said;
  try {
    return Number(pid) > 0 && readlinkSync(`/proc/${pid}/exe`) === join(realpathSync(LIB), name, 'node');
  } catch {
    // It ended meanwhile.
    return false;
  }
}
const isActive = (unit: string) => systemctl('is-active', unit).said === 'active';
/** The services belong to the account and not to the folder that HOME names, so with another HOME they would be somebody else's. */
const isOwnHome = home === userInfo().homedir;

const LEAVE = `Somebody with an administrator's rights types: loginctl enable-linger ${userInfo().username}`;

const linkTo = (name: string) => {
  rmSync(join(LIB, 'current.new'), { force: true });
  symlinkSync(name, join(LIB, 'current.new'));
  renameSync(join(LIB, 'current.new'), join(LIB, 'current'));
};

/** Whether the store of this computer answers, and no other program at its port. It opens its door only once its writer has read everything. */
const answers = () => new Promise<boolean>((done) => {
  const ca = readIf(join(OWN, 'store.pem'));
  if (!ca) return done(false);
  const line = connect({ host: '127.0.0.1', port: PORT, ca, checkServerIdentity: () => undefined, minVersion: 'TLSv1.3', timeout: 5_000 });
  const over = (said: boolean) => {
    line.destroy();
    done(said);
  };
  line.once('secureConnect', () => over(true)).once('error', () => over(false)).once('timeout', () => over(false)).once('close', () => done(false));
});
async function isReady() {
  for (const until = performance.now() + READY_MS; performance.now() < until; await sleep(250)) {
    if (await answers()) return true;
    if (Number(systemctl('show', '--property=NRestarts', '--value', STORE).said) >= TRIES) return false;
  }
  return false;
}

/** Whether another program has the port of the store, at the address where the store listens. */
const isPortTaken = () => new Promise<boolean>((done, fail) => {
  const line = createServer();
  line.once('error', (error: NodeJS.ErrnoException) => { if (error.code === 'EADDRINUSE') done(true); else fail(error); });
  line.listen(PORT, '127.0.0.1', () => line.close(() => done(false)));
});

/** Whether the services start with the computer. */
async function lingers() {
  if (!run('loginctl', 'show-user', userInfo().username, '--property=Linger').said.endsWith('=yes')) run('loginctl', 'enable-linger', userInfo().username);
  // The services of an account that has just been let do so need a moment until they can be spoken to.
  for (let n = 0; n < 40 && !systemctl('show-environment').ok; n++) await sleep(250);
  return run('loginctl', 'show-user', userInfo().username, '--property=Linger').said.endsWith('=yes');
}

/** Lays the release beside the others. Its name holds the checksum, so what lies there under this name is the same. */
function lay(release: string, name: string) {
  chmodSync(folder(LIB), 0o700);
  for (const half of readdirSync(LIB).filter((one) => one.startsWith('half-'))) rmSync(join(LIB, half), { recursive: true });
  if (existsSync(join(LIB, name))) return;
  const half = join(LIB, `half-${process.pid}`);
  cpSync(release, half, { recursive: true });
  renameSync(half, join(LIB, name));
}

/** What the person types for it. */
function layCommand() {
  const program = 'src/asker/programs/records.ts';
  if (!existsSync(join(LIB, 'current', program))) return 'records';
  const there = readIf(COMMAND);
  if (there !== undefined && !there.includes(MARK)) {
    say(`${COMMAND} belongs to another program and stays as it is, so the command records is missing here.`);
    return 'records';
  }
  folder(join(home, '.local/bin'));
  put(COMMAND, `#!/bin/sh\n${MARK}\nexec "$HOME/.local/lib/records-room/current/node" --disable-warning=ExperimentalWarning "$HOME/.local/lib/records-room/current/${program}" "$HOME" 127.0.0.1 7373 "$(cat "$HOME/.config/areas/This computer.txt")" "$@"\n`, 0o755);
  if (env.PATH?.split(':').includes(join(home, '.local/bin'))) return 'records';
  say(`${join(home, '.local/bin')} is not on your PATH, so type the command with its folder: ${COMMAND}`);
  return COMMAND;
}

/** The name of this computer, and whether it had none so far. */
function nameComputer() {
  const path = join(folder(CARDS), 'This computer.txt');
  const there = readIf(path)?.trim();
  if (there) return { here: there, isNew: false };
  const here = hostname().split('.')[0];
  put(path, `${here}\n`, 0o644);
  return { here, isNew: true };
}

/** The service that does not start, or nothing. */
async function start(units: string[], name: string, isRenamed: boolean) {
  let changed = isRenamed;
  folder(UNITS);
  for (const unit of units) changed = put(join(UNITS, unit), readFileSync(join(LIB, 'current/linux', unit), 'utf8'), 0o644) || changed;
  must('daemon-reload');
  must('--quiet', 'enable', ...units);
  for (const unit of units) {
    if (changed || !runsFrom(name, unit)) must('restart', unit);
    // The taker reads by which certificate it knows the store once, at its start.
    if (unit === STORE && !await isReady()) return unit;
    if (unit !== STORE) await sleep(STEADY_MS);
    if (!isActive(unit)) return unit;
  }
  return undefined;
}

async function install(asksStore: boolean) {
  const release = import.meta.dirname;
  const { version, sum } = JSON.parse(readFileSync(join(release, 'release.json'), 'utf8')) as { version: string; sum: string };
  const name = `${version}-${sum.slice(0, 12)}`;
  const withStore = asksStore || existsSync(join(UNITS, STORE));
  if (withStore && !isActive(STORE) && await isPortTaken()) throw new Stop(`Another program has port ${PORT}, on which the archive answers, so nothing was installed. Which one: ss -ltnp 'sport = :${PORT}'`);
  chmodSync(folder(OWN), 0o700);
  const started = JSON.parse(readIf(STARTED) || '{}') as { release?: string; on?: string };
  const before = started.release && started.release !== name && existsSync(join(LIB, started.release)) ? started.release : undefined;
  lay(release, name);
  linkTo(name);
  const { here, isNew } = nameComputer();
  if (isNew) say(`This computer is called ${here} from now on. If a card names it otherwise, write that name into ${join(CARDS, 'This computer.txt')} and type this again.`);
  const command = layCommand();
  const stays = await lingers();
  if (!systemctl('show-environment').ok) throw new Stop(`Records Room ${version} lies in ${LIB}. Nothing was started, because systemd here does not answer to this account while nobody is signed in.\n${LEAVE}`);

  const units = [...withStore ? [STORE] : [], TAKER];
  const failed = await start(units, name, started.on !== here);
  if (failed && before) {
    linkTo(before);
    const also = await start(units, before, true);
    throw new Stop(`${version} did not start. ${here} ${also ? 'has none that starts' : 'goes on with the one before'}. What it said: journalctl --user --unit ${failed}`);
  }
  if (failed) throw new Stop(`Records Room ${version} did not start on ${here}. What it said: journalctl --user --unit ${failed}`);
  put(STARTED, `${JSON.stringify({ release: name, on: here })}\n`);
  // The one before stays, for a program that still runs from it.
  if (before) for (const old of readdirSync(LIB)) if (![name, before, 'current', 'started.json'].includes(old)) rmSync(join(LIB, old), { recursive: true });

  if (withStore) say(`Records Room ${version} runs on ${here}, under your name. Every program that runs under your name here, agents too,`, "can open the archive's files, with all areas. In a terminal of your own type:", `${command} open`);
  else say(`Records Room ${version} runs on ${here}. Not joined yet. What is said here waits here until it is.`);
  if (!stays) say('It starts when you sign in, and not with the computer, because this computer does not let you decide that.', LEAVE);
}

/** Ends both, for good. */
function stop() {
  const there = [TAKER, STORE].filter((unit) => existsSync(join(UNITS, unit)));
  if (there.length) must('--quiet', 'disable', '--now', ...there);
}

function remove() {
  stop();
  for (const unit of [TAKER, STORE]) rmSync(join(UNITS, unit), { force: true });
  systemctl('daemon-reload');
  rmSync(LIB, { recursive: true, force: true });
  if (readIf(COMMAND)?.includes(MARK)) rmSync(COMMAND);
  say(`The programs of Records Room are gone from this computer. The archive, the key and what waits stay in ${OWN}`);
}

const asked = process.argv.slice(2);
const [how = ''] = asked;
try {
  if (process.platform !== 'linux') throw new Stop('This release runs on Linux only.');
  if (asked.length > 1 || !['', '--store', '--stop', '--remove'].includes(how)) throw new Stop('sh install [--store], sh install --stop, or sh install --remove');
  if (!isOwnHome) throw new Stop(`Nothing was changed: ${home} is not the home of ${userInfo().username}. Type it as whoever it is for.`);
  if (how === '--remove') remove();
  else if (how === '--stop') {
    stop();
    say('Records Room is stopped, also after a restart. This starts it again: sh install');
  } else await install(how === '--store');
} catch (error) {
  if (!(error instanceof Stop)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
