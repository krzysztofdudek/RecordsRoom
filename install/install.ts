// Puts a release on this computer, under the name of whoever types it. It asks nothing and needs no administrator.
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, hostname, networkInterfaces, userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { connect } from 'node:tls';
import { linux } from './linux/services.ts';
import { macos } from './macos/services.ts';
import { address as addressFile, ALL, areBoth, around, CACHE, DATA, elsewhere, gather, holdsBack, isOld, isOneDisk, OLD, OLD_PROGRAM, own, PROGRAM as LIB, shown, sizeOf, takeBack, tidy } from './places.ts';
import { called, isOlder, lost, type Release } from './releases.ts';
import { run, Stop } from './run.ts';

const home = homedir();
/** The release that started last, as which computer, and whether it did in the old folder. It is written only once everything runs. */
const STARTED = join(LIB, 'started.json');
const COMMAND = join(home, '.local/bin/records');
/** The folder of the cards, and the one where they lay before. */
const CARDS = [join(home, '.oma/areas'), join(home, '.config/areas')] as const;
/** The installer of the release that knows only the old folders. */
const OLDER = join(OLD_PROGRAM, 'current/install');
const services = process.platform === 'darwin' ? macos : linux;
const UNITS = join(home, services.folder);
const STORE = services.store;
const TAKER = services.taker;
/** The files of the services that lie here. */
const laid = () => [TAKER, STORE].filter((unit) => unit !== undefined).filter((unit) => existsSync(join(UNITS, unit)));
const PORT = 7373;
/** The path of a file on this computer that the store takes for the search by meaning, before it fetches one. */
const modelFile = () => join(addressFile(), '../model.txt');
/** How long a store may take until it answers: longer than the ten minutes that it gives its writer at the start. */
const READY_MS = 12 * 60_000;
/** A store that ended by itself so often ends the next time too. */
const TRIES = 3;
/** A program that breaks at its start is started again after five seconds, so one that stands so long after its start has not. */
const STEADY_MS = 2_000;
/** How long `records check` is asked again while it still says broken, or that Records Room has just started. */
const CHECK_MS = 2 * 60_000;
/** What the installer ends with, when it did what was asked: works, in place but does not work, in place and waits for the person. */
const WORKS = 0, BROKEN = 3, PERSON = 4;
const MARK = '# The command of Records Room, written by its installer.';

const say = (...lines: string[]) => console.log(lines.join('\n'));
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

/** Whether this service runs, and out of this release. The link says nothing of that: an update that was cut has moved it already. */
function runsFrom(name: string, unit: string) {
  const pid = services.pidOf(unit);
  try {
    return pid > 0 && services.programOf(pid) === join(realpathSync(LIB), name, 'node');
  } catch {
    // It ended meanwhile.
    return false;
  }
}
/** The services belong to the account and not to the folder that HOME names, so with another HOME they would be somebody else's. */
const isOwnHome = home === userInfo().homedir;

const linkTo = (name: string) => {
  rmSync(join(LIB, 'current.new'), { force: true });
  symlinkSync(name, join(LIB, 'current.new'));
  renameSync(join(LIB, 'current.new'), join(LIB, 'current'));
};

/** Whether the store of this computer answers, and no other program at its port. It opens its door only once its writer has read everything. */
const answers = (host = '127.0.0.1') => new Promise<boolean>((done) => {
  const ca = readIf(join(own(), 'store.pem'));
  if (!ca) return done(false);
  const line = connect({ host, port: PORT, ca, checkServerIdentity: () => undefined, minVersion: 'TLSv1.3', timeout: 5_000 });
  const over = (said: boolean) => {
    line.destroy();
    done(said);
  };
  line.once('secureConnect', () => over(true)).once('error', () => over(false)).once('timeout', () => over(false)).once('close', () => done(false));
});
async function isReady(unit: string) {
  const began = performance.now();
  for (let minute = 1; performance.now() - began < READY_MS; await sleep(250)) {
    if (performance.now() - began >= minute * 60_000) say(`The archive is still starting, ${minute++} min so far. With much in it that takes long.`);
    if (await answers()) return true;
    if (services.againOf(unit) >= TRIES) return false;
  }
  return false;
}

/** Whether another program has the port of the store, at the address where the store listens. */
const isPortTaken = () => new Promise<boolean>((done, fail) => {
  const line = createServer();
  line.once('error', (error: NodeJS.ErrnoException) => { if (error.code === 'EADDRINUSE') done(true); else fail(error); });
  line.listen(PORT, '127.0.0.1', () => line.close(() => done(false)));
});

type Started = { release?: string; before?: string; on?: string; isOld?: boolean };
const startedLast = () => JSON.parse(readIf(STARTED) || '{}') as Started;
/** The folder of a release that lies here, when it is whole. */
const lies = (name?: string) => name !== undefined && existsSync(join(LIB, name, 'release.json')) ? name : undefined;
const releaseOf = (folder: string) => JSON.parse(readFileSync(join(folder, 'release.json'), 'utf8')) as Release;

/** Lays the release beside the others. Its name holds the checksum of what runs, so what lies there under this name runs the same. What it says of its commit may be newer. */
function lay(release: string, name: string) {
  chmodSync(folder(LIB), 0o700);
  for (const half of readdirSync(LIB).filter((one) => one.startsWith('half-'))) rmSync(join(LIB, half), { recursive: true });
  if (existsSync(join(LIB, name))) {
    put(join(LIB, name, 'release.json'), readFileSync(join(release, 'release.json'), 'utf8'), 0o644);
    return;
  }
  const half = join(LIB, `half-${process.pid}`);
  cpSync(release, half, { recursive: true });
  renameSync(half, join(LIB, name));
}

/** Whether this computer brings to the archive of another one. `records join` writes that one's address before the certificate. */
const isJoined = () => !/^(-----BEGIN |$)/.test(readIf(join(own(), 'store.pem')) ?? '');

const program = 'src/asker/programs/records.ts';
/** What the person types for it. */
function layCommand() {
  if (!existsSync(join(LIB, 'current', program))) return 'records';
  const there = readIf(COMMAND);
  if (there !== undefined && !there.includes(MARK)) {
    say(`${COMMAND} belongs to another program and stays as it is, so the command records is missing here.`);
    return 'records';
  }
  folder(join(home, '.local/bin'));
  put(COMMAND, `#!/bin/sh\n${MARK}\nexec "$HOME/.oma/records-room/program/current/node" --disable-warning=ExperimentalWarning "$HOME/.oma/records-room/program/current/${program}" "$HOME" 127.0.0.1 7373 "$@"\n`, 0o755);
  if (process.env.PATH?.split(':').includes(join(home, '.local/bin'))) return 'records';
  say(`${join(home, '.local/bin')} is not on your PATH, so type the command with its folder: ${COMMAND}`);
  return COMMAND;
}

const NAME = 'This computer.txt';
const atHome = hostname().split('.')[0]!;
/** The names that this computer has in the folders of the cards: none, one, or two that differ. */
const names = () => [...new Set(CARDS.map((path) => readIf(join(path, NAME))?.trim() ?? '').filter(Boolean))];
/** The one it has, or a new one, which goes where the cards are. */
function nameComputer() {
  const [there] = names();
  if (there) return there;
  const at = CARDS.find((path) => existsSync(path) && readdirSync(path).some((one) => one.endsWith('.json'))) ?? CARDS.find((path) => existsSync(path)) ?? CARDS[0];
  put(join(folder(at), NAME), `${atHome}\n`, 0o644);
  say(`This computer is called ${atHome} from now on. If a card names it otherwise, write that name into ${join(at, NAME)} and type this again.`);
  return atHome;
}

/** launchd puts no home folder in the place of `%h`, as systemd does. */
function textOf(unit: string) {
  const text = readFileSync(join(LIB, 'current', services.release, unit), 'utf8');
  return services === macos ? text.replaceAll('%h', home.replaceAll('&', '&amp;').replaceAll('<', '&lt;')) : text;
}

/** The service that does not start, or nothing. */
async function start(units: string[], name: string, isOther: boolean) {
  let changed = isOther;
  folder(UNITS);
  for (const unit of units) changed = put(join(UNITS, unit), textOf(unit), 0o644) || changed;
  services.load(units);
  for (const unit of units) {
    if (changed || !runsFrom(name, unit)) await services.restart(unit);
    // The taker reads by which certificate it knows the store once, at its start.
    if (unit === STORE && !await isReady(unit)) return unit;
    if (unit !== STORE) await sleep(STEADY_MS);
    if (!services.pidOf(unit)) return unit;
  }
  return undefined;
}

/** An address that this computer has. The store listens nowhere else, and at no name, for a name may lead to another computer tomorrow. */
function ownAddress(asked: string) {
  const there = Object.values(networkInterfaces()).flatMap((all) => all ?? []).filter((one) => !one.internal && !one.address.startsWith('fe80:')).map((one) => one.address);
  if (!there.includes(asked)) throw new Stop(`Nothing was changed: ${asked} is no address of this computer. It has: ${there.join(', ') || 'none that another computer reaches'}`);
  return asked;
}

/** What this release needs of the file for the search by meaning, as its packing wrote it down. */
type Needs = { name: string; size: number; sum: string };
/** The store would pass over another file, and fetch one itself. */
async function proveModel(path: string, { name, size, sum }: Needs) {
  const found = createHash('sha256');
  try {
    const its = statSync(path);
    if (its.isFile() && its.size === size) for await (const part of createReadStream(path, { highWaterMark: 1024 * 1024 })) found.update(part as Uint8Array);
  } catch {
    // Whatever is wrong with it, nobody gets it.
    throw new Stop(`Nothing was changed: ${path} cannot be read.`);
  }
  // Of another size nothing was read, so this is the sum of no bytes.
  if (found.digest('hex') !== sum) throw new Stop(`Nothing was changed: ${path} is not the file that this release needs. It needs ${name}, with the checksum ${sum}`);
}

/** Brings what runs in the old folder into the new one. Gives why it did not, in words for the person, or nothing. */
async function moveIn(units: string[], name: string) {
  if (!isOneDisk()) return `${shown(ALL)} lies on another disk`;
  await services.end(units);
  try {
    gather();
    for (const unit of units) services.bringLog(unit);
  } catch (error) {
    if (isOld() && (error as NodeJS.ErrnoException).code === 'EXDEV') return `${shown(ALL)} lies on another disk`;
    // Whatever it was, what is said meanwhile has to come in.
    await start(units, name, false);
    throw error;
  }
  return undefined;
}

/** What `records check` says once the start is behind it, and what that means for whoever installed. */
async function health() {
  const ask = () => run(join(LIB, 'current/node'), '--disable-warning=ExperimentalWarning', join(LIB, 'current', program), home, '127.0.0.1', `${PORT}`, 'check');
  const waits = (said: string) => !/^Broken\./m.test(said) && /^(Waits for a person|Not joined)/m.test(said);
  const end = performance.now() + CHECK_MS;
  let { status, said, wrong } = ask();
  while (status === 1 && !waits(said) && performance.now() < end) {
    await sleep(STEADY_MS);
    ({ status, said, wrong } = ask());
  }
  const code = status === 0 ? WORKS : status === 4 || status === 5 || waits(said) ? PERSON : BROKEN;
  return { code, said: said || wrong };
}
/** Says why it does not work or what it waits for, and ends with the code for it. */
async function ends(broken = false) {
  const { code, said } = await health();
  if (code !== WORKS) say('records check says:', said);
  process.exitCode = broken ? BROKEN : code;
}
/** Why it did not start, with what `records check` says of that. */
const broke = async (why: string) => new Stop(`${why}\nrecords check says:\n${(await health()).said}`, BROKEN);

async function install(asksStore: boolean, older: boolean, address?: string, model?: string) {
  const release = import.meta.dirname;
  const packed = releaseOf(release);
  const { version, sum, model: needs } = packed;
  const name = `${version}-${sum.slice(0, 12)}`;
  const [one, other] = names();
  if (other !== undefined) throw new Stop(`Nothing was changed: this computer has two names, ${one} in ${join(CARDS[0], NAME)} and ${other} in ${join(CARDS[1], NAME)}. Write the right one into both.`);
  const [joined, had] = [isJoined(), STORE !== undefined && existsSync(join(UNITS, STORE))];
  if (joined && (asksStore || address !== undefined)) throw new Stop('Nothing was changed: this computer brings to the archive of another one, so it keeps none itself. Which one: records join');
  const withStore = !joined && (asksStore || had);
  if (address !== undefined && !withStore) throw new Stop('Nothing was changed: only the computer that keeps the archive has an address for the others. This makes it that one: sh install --store --address <address>');
  if (model !== undefined && !withStore) throw new Stop('Nothing was changed: only the computer that keeps the archive needs a file for the search by meaning. This makes it that one: sh install --store --model <file>');
  if (withStore && STORE && !services.pidOf(STORE) && await isPortTaken()) throw new Stop(`Another program has port ${PORT}, on which the archive answers, so nothing was installed. Which one: ss -ltnp 'sport = :${PORT}'`);
  const started = startedLast();
  const runs = lies(started.release);
  const there = runs ? releaseOf(join(LIB, runs)) : undefined;
  if (there && isOlder(packed, there)) {
    const loses = withStore ? lost(there, packed) : [];
    if (!older) throw new Stop([`Nothing was changed: the release here, ${called(there)}, is newer than this one, ${called(packed)}.`, ...loses, 'To put this one in all the same, type it once more with --older.'].join('\n'));
    if (loses.length) say(...loses);
  }
  if (model !== undefined) await proveModel(model, needs);
  chmodSync(folder(ALL), 0o700);
  chmodSync(folder(own()), 0o700);
  const wasOld = isOld();
  const before = runs !== name ? runs : undefined;
  // The one that --back goes to, also after the same release was put in again.
  const previous = before ?? lies(started.before);
  lay(release, name);
  linkTo(name);
  const here = nameComputer();
  const command = layCommand();
  const { not, but } = await services.ready(ALL);
  if (not) throw await broke(`Records Room ${version} lies in ${LIB}. Nothing was started, because ${not}`);

  if (joined && had && STORE) {
    await services.drop([STORE]);
    rmSync(join(UNITS, STORE));
  }
  if (address !== undefined || model !== undefined) folder(join(addressFile(), '..'));
  if (model !== undefined) put(modelFile(), `${model}\n`);
  const isElsewhere = address !== undefined && put(addressFile(), `${address.includes(':') ? `[${address}]` : address}\n`);
  const units = [...withStore && STORE ? [STORE] : [], TAKER];
  const note = () => put(STARTED, `${JSON.stringify({ release: name, before: previous, on: here, isOld: isOld() })}\n`);
  let failed = await start(units, name, started.on !== here || isElsewhere);
  let [stays, said]: (string | undefined)[] = [];
  // An installer that was killed had brought it over, and it has not shown yet that it works there.
  let isNew = !wasOld && started.isOld === true && !areBoth();
  if (wasOld && !failed) {
    note();
    stays = await moveIn(units, name);
    isNew = stays === undefined;
    failed = await start(units, name, false);
  }
  if (failed && isNew) {
    stays = `it did not start in ${shown(ALL)}`;
    said = services.log(failed);
    isNew = false;
    await services.end(units);
    takeBack();
    failed = await start(units, name, false);
  }
  if (failed && !before && !started.release && isOld() && existsSync(OLDER)) {
    const { ok } = run('sh', OLDER);
    throw new Stop(`${version} did not start. ${here} ${ok ? 'goes on with the one before' : 'has none that starts'}. What it said: ${services.log(failed)}`, ok ? 1 : BROKEN);
  }
  if (failed && before) {
    linkTo(before);
    const also = await start(units, before, true);
    const why = `${version} did not start. ${here} ${also ? 'has none that starts' : 'goes on with the one before'}. What it said: ${services.log(failed)}`;
    throw also ? await broke(why) : new Stop(why);
  }
  if (failed) throw await broke(`Records Room ${version} did not start on ${here}. What it said: ${services.log(failed)}`);
  note();
  if (!isOld()) tidy();
  // The one before stays, for --back and for a program that still runs from it.
  if (before) for (const old of readdirSync(LIB)) if (![name, before].includes(old) && existsSync(join(LIB, old, 'release.json')) && old !== 'current') rmSync(join(LIB, old), { recursive: true });
  if (before && !wasOld && !isNew) rmSync(OLD_PROGRAM, { recursive: true, force: true });

  if (joined && had) say(`${here} kept an archive itself before it joined another one. That one is stopped and stays as it is, in ${join(own(), 'archive')}`);
  if (withStore) say(`Records Room ${version} runs on ${here}, under your name. Every program that runs under your name here, agents too,`, "can open the archive's files, with all areas. In a terminal of your own type:", `${command} open`);
  else say(`Records Room ${version} runs on ${here}.${joined ? '' : ' What is said here waits here until it has joined.'}`, run(join(LIB, 'current/node'), '--disable-warning=ExperimentalWarning', join(LIB, 'current', program), home, '127.0.0.1', `${PORT}`, 'join').said);
  const unanswered = address !== undefined && !await answers(address);
  if (address !== undefined) say(!unanswered ? `The archive answers other computers at ${address}. Only one whose key you add is let in.` : `The archive does not answer at ${address}, where another program may have port ${PORT}: ss -ltnp 'sport = :${PORT}'`);
  if (isNew) say(`Everything of Records Room now lies in ${shown(ALL)}. Nothing was copied, and nothing is lost.`);
  if (isNew && existsSync(OLDER)) say(`Until the next update you can go back to ${releaseOf(join(OLD_PROGRAM, 'current')).version}: sh ${shown(join(LIB, 'current/install'))} --back`);
  if (stays !== undefined) say(`Records Room stays in ${shown(OLD)}, because ${stays}. Nothing is lost.${said === undefined ? '' : `\nWhat it said: ${said}`}`);
  if (areBoth()) say(`${shown(OLD)} is there too. Records Room uses ${shown(DATA)}, and nothing of the other folder was taken over or deleted.`);
  const llama = join(LIB, 'current/llama/llama-server');
  if (withStore && existsSync(llama) && !run(llama, '--version').ok) say('The search by meaning does not start here, so each question is searched by words alone. It needs OpenSSL 3 and libgomp, which an administrator installs, on Debian and Ubuntu with: apt install libssl3 libgomp1');
  if (but) say(but);
  // Without the command nobody can ask.
  await ends(unanswered || existsSync(join(LIB, 'current', program)) && !readIf(COMMAND)?.includes(MARK));
}

/** Starts the release before this one. It is this installer that waits for it, with its own limits. */
async function back(older: boolean) {
  const started = startedLast();
  const [now, before] = [lies(started.release), lies(started.before)];
  if (now && before && before !== now) return backTo(now, before, older, started);
  if (!existsSync(OLDER)) throw new Stop('Nothing was changed: no release before this one lies here.');
  const why = areBoth() ? `${shown(DATA)} and ${shown(OLD)} are both there, and going back needs the place of the second.` : holdsBack();
  if (why) throw new Stop(`Nothing was changed: ${why}`);
  const there = laid();
  if (there.length) await services.end(there);
  if (existsSync(DATA)) takeBack();
  rmSync(STARTED, { force: true });
  const { ok, said, wrong } = run('sh', OLDER);
  if (ok) return say(said);
  // Its own installer may give up on a large archive sooner than this one does.
  if (!STORE || !existsSync(join(UNITS, STORE)) || !await isReady(STORE)) throw new Stop(`${said}\n${wrong}`.trim(), BROKEN);
  await services.restart(TAKER);
  await sleep(STEADY_MS);
  if (!services.pidOf(TAKER)) throw new Stop(`${said}\n${wrong}`.trim(), BROKEN);
  say(`The release before this one runs again. Its archive needed longer than its own installer waits.`);
}

async function backTo(now: string, before: string, older: boolean, started: Started) {
  const [from, to] = [releaseOf(join(LIB, now)), releaseOf(join(LIB, before))];
  const units = [...STORE && existsSync(join(UNITS, STORE)) ? [STORE] : [], TAKER];
  const loses = units.length > 1 ? lost(from, to) : [];
  if (loses.length && !older) throw new Stop(['Nothing was changed.', ...loses, `To go back to ${called(to)} all the same: sh ${shown(join(LIB, 'current/install'))} --back --older`].join('\n'));
  if (loses.length) say(...loses);
  const { not } = await services.ready(ALL);
  if (not) throw new Stop(`Nothing was changed, because ${not}`);
  const here = names()[0] ?? started.on ?? atHome;
  linkTo(before);
  const failed = await start(units, before, true);
  if (failed) {
    const log = services.log(failed);
    linkTo(now);
    const also = await start(units, now, true);
    const why = `${called(to)} did not start. ${here} ${also ? 'has none that starts' : 'goes on with the one it had'}. What it said: ${log}`;
    throw also ? await broke(why) : new Stop(why);
  }
  put(STARTED, `${JSON.stringify({ release: before, on: here, isOld: isOld() })}\n`);
  say(`Records Room ${called(to)} runs on ${here} again. To return to ${called(from)}: sh ${shown(join(LIB, now, 'install'))}${isOlder(from, to) ? ' --older' : ''}`);
  await ends();
}

/** Ends both, for good. */
async function stop() {
  const there = laid();
  if (there.length) await services.drop(there);
}

async function remove() {
  const holding = around([ALL, OLD_PROGRAM, ...areBoth() ? [] : [OLD]]);
  if (holding) throw new Stop(`Nothing was changed: the archive lies in ${shown(elsewhere())}, which is inside ${shown(holding)}, and --remove deletes that. Move the archive out of it first, and name where it then lies in ${shown(join(ALL, 'config/archive.txt'))}.`);
  await stop();
  for (const unit of laid()) rmSync(join(UNITS, unit));
  const left = services.forget();
  for (const path of [LIB, OLD_PROGRAM, CACHE]) rmSync(path, { recursive: true, force: true });
  if (readIf(COMMAND)?.includes(MARK)) rmSync(COMMAND);
  const here = names()[0] ?? atHome;
  say(`Records Room no longer runs on ${here}. The programs, the command and what can be made again are gone.`);
  const [place, outside] = [isOld() ? OLD : ALL, elsewhere()];
  if (existsSync(own())) {
    const holds = !outside && existsSync(join(own(), 'archive')) ? `the archive with everything that was said, ${sized(sizeOf(place))}` : waits() && `what was said here and not brought yet, ${sized(waits())}`;
    say(holds ? `${shown(place)} still holds the settings, the keys and ${holds}.` : `${shown(place)} still holds the settings and the keys.`);
  }
  if (outside) say(`The archive lies in ${shown(outside)} and stays there.`);
  if (left) say(left);
  if (!existsSync(own()) || !process.stdin.isTTY || !process.stdout.isTTY) return;
  const asks = createInterface({ input: process.stdin, output: process.stdout });
  const typed = await asks.question('Nobody can bring that back. To delete it too type the name of this computer, or press Enter to keep it: ').finally(() => asks.close());
  if (typed.trim() !== here) return say(`${shown(place)} stays.`);
  // A folder that was there beside the new one was never ours to use, and stays. The file in its place goes.
  if (place === OLD || !areBoth()) rmSync(OLD, { recursive: true, force: true });
  rmSync(ALL, { recursive: true, force: true });
  say(`${shown(place)} is gone.`);
}
const sized = (bytes: number) => bytes >= 100_000_000 ? `${(bytes / 1_000_000_000).toFixed(bytes < 10_000_000_000 ? 1 : 0)} GB` : `${Math.ceil(bytes / 1_000_000)} MB`;
/** As the taker noted it last. */
const waits = () => (JSON.parse(readIf(join(own(), 'note.json')) || '{}') as { waits?: number }).waits ?? 0;

const asked = process.argv.slice(2);
const older = asked.includes('--older');
if (older) asked.splice(asked.indexOf('--older'), 1);
const [how = ''] = asked;
try {
  if (!['linux', 'darwin'].includes(process.platform)) throw new Stop('This release runs on Linux and macOS only.');
  const at = asked.indexOf('--model');
  // A path may hold spaces.
  const [, named] = at < 0 ? [] : asked.splice(at, 2);
  if (at >= 0 && (!named || !existsSync(named))) throw new Stop(named ? `Nothing was changed: ${named} is not there.` : 'Say which file: sh install --store --model <file>');
  const model = named && resolve(named);
  const [, store, address] = /^(--store)?(?: ?--address (\S+))?$/.exec(asked.join(' ')) ?? [];
  if (asked.length && !store && !address && !(asked.length === 1 && ['--stop', '--back', '--remove'].includes(how)) || older && ['--stop', '--remove'].includes(how)) throw new Stop('sh install [--store] [--address <address>] [--model <file>] [--older], sh install --stop, sh install --back [--older], or sh install --remove');
  if (services === macos && (store || address || model)) throw new Stop('Nothing was changed: only a computer with Linux keeps the archive. A Mac brings to it, and asks it: sh install');
  if (!isOwnHome) throw new Stop(`Nothing was changed: ${home} is not the home of ${userInfo().username}. Type it as whoever it is for.`);
  if (how === '--remove') await remove();
  else if (how === '--back') await back(older);
  else if (how === '--stop') {
    await stop();
    say('Records Room is stopped, also after a restart. This starts it again: sh install');
  } else await install(store !== undefined, older, address === undefined ? undefined : ownAddress(address), model);
} catch (error) {
  if (!(error instanceof Stop)) throw error;
  console.error(error.message);
  process.exitCode = error.code;
}
