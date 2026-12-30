// Installs a release on a throwaway Linux computer, under an account without an administrator's rights. It needs Docker.
//   node test/sizes/installing.ts [all|whole|changes|odd|withoutLeave|together|meaning|updated|waits] [<commit whose release is updated>]
// `LLAMA` names the archive of llama-server, which is fetched without it.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { MODEL } from '../../src/store/search/offers.ts';
import { openT3 } from '../driver/t3.ts';

const IMAGE = 'records-room-linux';
/** In a container without rights over the computer around it systemd cannot lay these around polkit, and then does not start it. What polkit allows stays the same. */
const FILTERS = ['SystemCallFilter=', 'SystemCallArchitectures=', 'RestrictAddressFamilies=', 'RestrictNamespaces=no', 'RestrictRealtime=no', 'RestrictSUIDSGID=no', 'MemoryDenyWriteExecute=no', 'LockPersonality=no', 'ProtectClock=no', 'ProtectHostname=no', 'ProtectKernelModules=no', 'ProtectKernelLogs=no', 'ProtectKernelTunables=no', 'PrivateDevices=no'];
/** With polkit an account may say itself that its services start with the computer, and without it only an administrator may. */
const LINUX = `FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv dbus libpam-systemd polkitd procps && useradd -m alice && useradd -m ada
RUN mkdir /etc/systemd/system/polkit.service.d && printf '%s\\n' '[Service]' ${FILTERS.map((one) => `'${one}'`).join(' ')} > /etc/systemd/system/polkit.service.d/container.conf
STOPSIGNAL SIGRTMIN+3
CMD ["/sbin/init"]`;
/** With these systemd runs in a container without such rights. */
const SYSTEMD = ['--cgroupns=private', '--security-opt', 'writable-cgroups=true', '--tmpfs', '/run', '--tmpfs', '/run/lock', '--tmpfs', '/tmp'];
const ALL = '/home/alice/.oma/records-room';
const OWN = `${ALL}/data`;
/** Where releases before 0.1.0 of this trial kept everything. */
const OLD = '/home/alice/.local/share/records-room';

const scratch = mkdtempSync(join(tmpdir(), 'installing-'));
// The accounts of that computer read it, too.
chmodSync(scratch, 0o755);
const names: string[] = [];
// Also when it is ended from outside.
process.on('exit', () => {
  if (names.length) spawnSync('docker', ['rm', '--force', '--volumes', ...names], { stdio: 'ignore' });
  rmSync(scratch, { recursive: true, force: true });
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => process.exit(128 + constants.signals[signal]));
const began = performance.now();
const proved = (what: string) => console.log(`${((performance.now() - began) / 1000).toFixed(0).padStart(3)} s  ${what}`);

/** A release with another number, which differs in this one file. */
function other(name: string, version: string, path: string, change: (text: string) => string, says: object = {}) {
  const folder = join(scratch, name);
  cpSync(join(scratch, 'release'), folder, { recursive: true, filter: (from) => !from.endsWith('/node') });
  linkSync(join(scratch, 'release/node'), join(folder, 'node'));
  writeFileSync(join(folder, path), change(readFileSync(join(folder, path), 'utf8')));
  const packed = JSON.parse(readFileSync(join(folder, 'release.json'), 'utf8')) as object;
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ ...packed, version, sum: name.padEnd(64, '0'), ...says }));
}

async function computer(name: string, ...more: string[]) {
  const id = `records-room-${name}-${process.pid}`;
  names.push(id);
  const { status, stderr } = spawnSync('docker', ['run', '--detach', ...SYSTEMD, '--hostname', `${name}.example`, '--name', id, '--volume', `${scratch}:/releases:ro`, ...more, IMAGE], { encoding: 'utf8' });
  if (status) throw new Error(/security-opt/.test(stderr) ? `This Docker is too old: it does not know writable-cgroups.\n${stderr}` : `${id} does not start: ${stderr}`);
  const as = (who: string, command: string) => new Promise<{ code: number; text: string }>((done) => {
    execFile('docker', ['exec', '--user', who, '--env', `HOME=/home/${who}`, id, 'sh', '-c', command], { encoding: 'utf8' }, (error, out, wrong) => done({ code: error ? Number(error.code) : 0, text: `${out}${wrong}`.trim() }));
  });
  const until = async (what: string, command: string, like: RegExp, within = 60_000) => {
    let last = '';
    for (const end = performance.now() + within; performance.now() < end; await sleep(250)) if (like.test(last = (await as('alice', command)).text)) return last;
    throw new Error(`${what}: ${last}\n${(await as('alice', `cat ${OWN}/note.json; ls -R ${OWN}`)).text}\n${(await as('root', 'journalctl --no-pager -n 10')).text}`);
  };
  const isUp = () => until('the computer does not start', 'systemctl is-system-running', /running|degraded/);
  await isUp();
  const alice = (command: string) => as('alice', command);
  /** Typed in a window of her own, with her passphrase, so many times. */
  const window = (word: string, times = 1) => alice(`(${"sleep 3; printf 'crate on the quay\\r'; ".repeat(times)}sleep 5) | script -qec '$HOME/.local/bin/records ${word}' /dev/null`);
  return { id, as, until, isUp, alice, window, services: async () => (await as('alice', 'XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user show --property=ActiveState --property=MainPID --value records-room records-room-taker')).text.split(/\s+/) };
}

async function whole() {
  const { id, as, until, isUp, alice, window, services } = await computer('harbor');
  // Before the first start: a card, a message in T3, and a conversation of Claude Code that T3 does not know.
  await alice(`mkdir -p ~/.oma/areas ~/.claude/projects/returns ~/.t3/userdata && cp /releases/Studio.json ~/.oma/areas/ && cp /releases/one.jsonl ~/.claude/projects/returns/ && cp /releases/t3/* ~/.t3/userdata/`);
  const first = await alice('sh /releases/release/install --store');
  console.log(first.text);
  // In place, and it waits for the passphrase.
  assert.equal(first.code, 4);
  assert.match(first.text, /called harbor[^]*runs on harbor, under your name[^]*records check says:[^]*Nobody has chosen a passphrase/);
  const [pid, up, takerPid, takerUp] = await services();
  assert.deepEqual([up, takerUp], ['active', 'active']);
  proved('one command installs it, and asks nothing');

  const again = await alice('sh /releases/release/install --store');
  assert.deepEqual([again.code, await services()], [4, [pid, up, takerPid, takerUp]]);
  proved('a second time changes nothing, and nothing is started anew');

  assert.equal((await as('ada', `cat ${OWN}/key.pem ${OWN}/archive/key.pem; ls ${OWN} ${OWN}/archive ${ALL}/program`)).text.match(/Permission denied/g)?.length, 5);
  assert.doesNotMatch((await as('root', `find ${OWN} ${ALL}/program -maxdepth 0 -perm /077`)).text, /./);
  assert.match((await alice('XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user list-timers --all; crontab -l 2>&1')).text, /0 timers listed/);
  proved('another account opens nothing, and no timer stands');

  // A taker trusts a card only once it saw it twice, a minute apart.
  await until('records does not say what is missing', '~/.local/bin/records find start', /has not set the archive up yet\. Tell them: records open/, 120_000);
  assert.equal((await alice(`ls ${OWN}/archive/areas`)).code, 2);
  assert.deepEqual([(await alice('CLAUDECODE=1 ~/.local/bin/records open')).code, (await alice('~/.local/bin/records open < /dev/null')).code], [4, 4]);
  const chosen = await window('open');
  console.log(chosen.text);
  assert.match(chosen.text, /This archive is new and empty\.[^]*Passphrase:[^]*It begins now/);
  assert.doesNotMatch(chosen.text, /quay/);
  proved('nothing comes in and no agent may open it, until a passphrase is chosen in a window');
  const finds = async () => assert.match(await until('records finds nothing', '~/.local/bin/records find start', /When does the pilot start\?/, 180_000), /^Looked /);
  // What the person reads on the way there, each line once.
  const onTheWay: string[] = [];
  for (const end = performance.now() + 180_000; performance.now() < end && !/^Looked through/.test(onTheWay.at(-1) ?? ''); await sleep(1_000)) {
    const head = (await alice('~/.local/bin/records find start')).text.split('\nWhat follows')[0]!;
    if (head !== onTheWay.at(-1)) onTheWay.push(head);
  }
  console.log(onTheWay.join('\n---\n'));
  await finds();
  assert.doesNotMatch(onTheWay.at(-1)!, /could not be read/);
  proved('`records find` answers');
  const state = await window('open');
  console.log(state.text);
  assert.match(state.text, /Passphrase for harbor:[^]*COMPUTERS[^]*harbor +Studio/);
  proved('the passphrase opens the state');

  execFileSync('docker', ['restart', id], { stdio: 'ignore' });
  await isUp();
  await until('the services do not start with the computer', 'XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user is-active records-room records-room-taker', /^active\nactive$/);
  assert.equal((await as('root', 'loginctl list-sessions --no-legend | grep -v manager')).text, '');
  await until('the taker does not reach the store', `cat ${OWN}/note.json`, /"heard":"heard"/, 90_000);
  proved('after a restart both run and speak with each other, with nobody signed in');
  await finds();
  proved('and `records find` answers again');
  await until('nothing came in', `find ${OWN}/archive/areas -name '2026-*.sqlite'`, /11-30\.1\.sqlite[^]*12-14\.1\.sqlite|12-14\.1\.sqlite[^]*11-30\.1\.sqlite/, 90_000);
  proved('what T3 and Claude Code had before is in the archive');

  // The first copy is due an hour after the start. The same program makes it here at once, while the store is away.
  const service = (does: string) => alice(`XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user ${does} records-room`);
  await service('stop');
  const steps = Array.from({ length: 20 }, (_, n) => JSON.stringify({ n, ask: { do: 'copy' } })).join('\n');
  const copied = await alice(`cd ~/.oma/records-room/program/current && echo '${steps}' | ./node --disable-warning=ExperimentalWarning src/store/programs/writer.ts $HOME | grep -v told; ls ${OWN}/archive/copies/*/copy.json`);
  assert.match(copied.text, /"answer":"more"[^]*"answer":\d+[^]*copies\/\d+\/copy\.json/);
  await alice(`rm ${OWN}/archive/state.sqlite*; echo damaged > ${OWN}/archive/orders.sqlite`);
  await service('start');
  const broken = await until('the archive does not say what is broken', "(sleep 2) | script -qec '$HOME/.local/bin/records open' /dev/null", /The archive stands still/);
  console.log(broken);
  const name = /records open restore "(.*)"/.exec(broken)?.[1];
  const back = await window(`open restore "${name}"`, 2);
  console.log(back.text);
  assert.match(back.text, /Only what cannot be read goes back[^]*What cannot be read goes back to the copy/);
  await finds();
  const mended = await window('open');
  console.log(mended.text);
  assert.match(mended.text, /went back to the copy of[^]*COPIES/);
  proved('without its state and its orders the archive says so, and has them back out of its copy at the word of the person');
}

async function changes() {
  const { alice, services } = await computer('wren');
  const states = async () => (await services()).filter((one) => /^[a-z]/.test(one));
  assert.equal((await alice('sh /releases/release/install --store')).code, 4);
  const newer = await alice('sh /releases/newer/install');
  assert.match(newer.text, /Records Room 0\.2\.0 runs on wren/);
  assert.match((await alice('readlink ~/.oma/records-room/program/current')).text, /^0\.2\.0-/);
  proved('a newer release takes its place, with the store');
  const broken = await alice('sh /releases/broken/install');
  assert.deepEqual([broken.code, /0\.3\.0 did not start\. wren goes on with the one before/.test(broken.text)], [1, true]);
  assert.match((await alice('readlink ~/.oma/records-room/program/current')).text, /^0\.2\.0-/);
  assert.deepEqual(await states(), ['active', 'active']);
  proved('one that does not start gives way to the one before');

  const current = async () => (await alice('readlink ~/.oma/records-room/program/current')).text;
  const install = 'sh ~/.oma/records-room/program/current/install';
  for (const name of ['release', 'earlier-commit', 'no-commit']) {
    const older = await alice(`sh /releases/${name}/install`);
    assert.deepEqual([older.code, /^Nothing was changed: the release here, 0\.2\.0 of commit 2000aaa, is newer than this one, [^]*--older\.$/.test(older.text)], [1, true], older.text);
  }
  assert.match(await current(), /^0\.2\.0-newer/);
  proved('an older release, by its number or by its commit, is not put over a newer one');
  const back = await alice(`${install} --back`);
  assert.deepEqual([back.code, /Records Room 0\.1\.1 [^]*runs on wren again\. To return to 0\.2\.0 of commit 2000aaa: sh ~\/\.oma\/records-room\/program\/0\.2\.0-newer\S*\/install/.test(back.text)], [4, true], back.text);
  assert.match(await current(), /^0\.1\.1-/);
  assert.deepEqual(await states(), ['active', 'active']);
  assert.equal((await alice('sh /releases/newer/install')).code, 4);
  assert.equal((await alice('sh /releases/no-commit/install --older')).code, 4);
  assert.match(await current(), /^0\.2\.0-no-commit/);
  assert.equal((await alice('sh /releases/new-form/install')).code, 4);
  const unread = await alice(`${install} --back`);
  assert.deepEqual([unread.code, /^Nothing was changed\.\n[^]*cannot read[^]*--back --older$/.test(unread.text)], [1, true], unread.text);
  assert.equal((await alice(`${install} --back --older`)).code, 4);
  assert.match(await current(), /^0\.2\.0-no-commit/);
  assert.equal((await alice('sh /releases/newer/install')).code, 4);
  proved('--back starts the release before this one, and says first what that one cannot read');

  assert.equal((await alice('sh /releases/newer/install --stop')).code, 0);
  assert.deepEqual(await states(), ['inactive', 'inactive']);
  assert.equal((await alice('sh /releases/newer/install')).code, 4);
  assert.deepEqual(await states(), ['active', 'active']);
  proved('stopped, and started again');

  const kept = `cd ${OWN} && cat key.pem archive/key.pem | cksum && ls archive`;
  const before = await alice(kept);
  const gone = await alice('sh ~/.oma/records-room/program/current/install --remove');
  assert.match(gone.text, /^Records Room no longer runs on wren\. The programs, the command and what can be made again are gone\.\n~\/\.oma\/records-room still holds the settings, the keys and the archive with everything that was said, \d+ MB\.\n.*loginctl disable-linger alice$/);
  assert.equal((await alice(kept)).text.split('\n')[0], before.text.split('\n')[0]);
  assert.equal((await alice('ls ~/.oma/records-room ~/.config/systemd/user | grep -iE "records.*service|program|cache"; pgrep -u alice node')).text, '');
  assert.equal((await alice('sh /releases/newer/install --store')).code, 4);
  assert.equal((await alice(kept)).text.split('\n')[0], before.text.split('\n')[0]);
  proved('taken away it leaves the archive and the key, and goes on with them when it comes back');
  const typed = (name: string) => alice(`(sleep 3; printf '${name}\\r'; sleep 1) | script -qec 'sh /releases/newer/install --remove' /dev/null`);
  assert.match((await typed('')).text, /Nobody can bring that back\. [^]*~\/\.oma\/records-room stays\./);
  assert.match((await typed('wre')).text, /~\/\.oma\/records-room stays\./);
  assert.equal((await alice(kept)).text.split('\n')[0], before.text.split('\n')[0]);
  assert.match((await typed('wren')).text, /~\/\.oma\/records-room is gone\./);
  assert.equal((await alice('ls -d ~/.oma/records-room ~/.local/share/records-room 2>/dev/null')).text, '');
  proved('and deletes them only when somebody types the name of the computer in a window');
}

/** What the first update must not get wrong, and what is said before anything is written. */
async function odd() {
  const { as, alice, services } = await computer('kestrel');
  const lib = '~/.oma/records-room/program';
  const nothing = async () => assert.equal((await as('root', 'ls -A /home/alice/.local /home/alice/.config /home/alice/.oma 2>/dev/null')).text, '');
  const foreign = await as('root', 'HOME=/home/alice sh /releases/release/install --store');
  assert.deepEqual([foreign.code, foreign.text], [1, 'Nothing was changed: /home/alice is not the home of root. Type it as whoever it is for.']);
  await nothing();
  await alice(`(/releases/release/node -e "require('net').createServer().listen(7373)" & echo $! > /tmp/other) > /dev/null 2>&1; sleep 1`);
  const taken = await alice('sh /releases/release/install --store');
  assert.deepEqual([taken.code, /^Another program has port 7373/.test(taken.text)], [1, true], taken.text);
  await nothing();
  await alice('kill $(cat /tmp/other)');
  proved('nothing is written for another account, nor when the port is taken, and both are named');

  const first = await alice('sh /releases/release/install --store');
  assert.equal(first.code, 4, first.text);
  assert.match(first.text, /\/home\/alice\/\.local\/bin is not on your PATH[^]*\/home\/alice\/\.local\/bin\/records open\nrecords check says:/);
  assert.doesNotMatch((await alice('PATH="$HOME/.local/bin:$PATH" sh /releases/release/install --store')).text, /PATH/);
  await alice("echo '#!/bin/sh' > ~/.local/bin/records");
  const theirs = await alice('sh /releases/release/install --store');
  assert.deepEqual([theirs.code, /belongs to another program[^]*records check says:/.test(theirs.text), (await alice('cat ~/.local/bin/records')).text], [3, true, '#!/bin/sh'], theirs.text);
  await alice('rm ~/.local/bin/records');
  proved('with the command records taken by another program it is in place, and does not work');
  const running = async () => {
    const [store, , taker] = await services();
    return (await alice(`readlink /proc/${store}/exe /proc/${taker}/exe`)).text.split('\n').map((path) => path.split('/').at(-2)!.split('-')[0]);
  };
  /** Ends the installer in the moment after it moved the link. */
  const cut = (release: string, version: string) => alice(`sh /releases/${release}/install & pid=$!; until readlink ${lib}/current | grep -q '^${version}-'; do :; done; kill -9 $pid`);
  await cut('newer', '0.2.0');
  assert.deepEqual([(await alice(`readlink ${lib}/current`)).text.split('-')[0], await running()], ['0.2.0', ['0.1.1', '0.1.1']]);
  assert.equal((await alice('sh /releases/newer/install')).code, 4);
  assert.deepEqual(await running(), ['0.2.0', '0.2.0']);
  proved('an update that was cut is carried out the next time');
  await cut('broken', '0.3.0');
  const broken = await alice('sh /releases/broken/install');
  assert.deepEqual([broken.code, /0\.3\.0 did not start\. kestrel goes on with the one before/.test(broken.text), await running()], [1, true, ['0.2.0', '0.2.0']], broken.text);
  proved('and one that was cut and does not start still gives way to the one that ran');
}

async function withoutLeave() {
  const { as, alice } = await computer('mill');
  await as('root', 'systemctl mask --now polkit; rm -f /usr/share/polkit-1/actions/org.freedesktop.login1.policy');
  const alone = await alice('sh /releases/release/install --store');
  assert.deepEqual([alone.code, /Nothing was started[^]*loginctl enable-linger alice/.test(alone.text)], [3, true], alone.text);
  // As if she had signed in.
  await as('root', 'systemctl start user@$(id -u alice)');
  const { code, text } = await alice('sh /releases/release/install --store');
  assert.deepEqual([code, /runs on mill[^]*starts when you sign in[^]*loginctl enable-linger alice/.test(text)], [4, true], text);
  proved('where a computer does not let an account start services by itself, the installer says so and what to type');
}

const before = `mkdir -p ~/.config/areas ~/.claude/projects/returns ~/.t3/userdata && cp /releases/Studio.json ~/.config/areas/ && cp /releases/one.jsonl ~/.claude/projects/returns/ && cp /releases/t3/* ~/.t3/userdata/`;
/** The release of an earlier commit has an archive with something in it, in the old folders, and this one takes its place and brings it over. */
async function updated() {
  const { until, alice, window } = await computer('finch');
  await alice(before);
  const first = await alice('sh /releases/before/install --store');
  assert.equal(first.code, 0, first.text);
  await until('the cards are not known', '~/.local/bin/records find start', /has not set the archive up yet/, 120_000);
  assert.match((await window('open')).text, /It begins now/);
  const finds = async () => {
    const found = await until('records finds nothing', '~/.local/bin/records find start', /^Looked through[^]*When does the pilot start\?/, 240_000);
    const audit = await until('what a file of Claude Code said is gone', '~/.local/bin/records find audit', /After the audit\./, 120_000);
    assert.doesNotMatch(audit + found, /could not be read/);
  };
  await finds();
  assert.equal((await alice(`echo ${OLD}/archive/copies > ${OLD}/archive/copies.txt; mkdir ${OLD}/tools`)).code, 0);
  proved('the earlier release has an archive with something in it');

  const kept = (own: string) => `cd ${own} && cat key.pem archive/key.pem | cksum && for one in archive/areas/*/records/2026-*.sqlite; do echo $one; done`;
  /** The rows of each table in the files of the archive, but for the index, which is made again. */
  const counted = async (own: string) => {
    const { code, text } = await alice(`cd ${own}/archive && /releases/release/node --disable-warning=ExperimentalWarning /releases/count.mjs`);
    assert.equal(code, 0, text);
    return text;
  };
  const was = (await alice(kept(OLD))).text;
  const count = await counted(OLD);
  console.log(count);
  assert.match(count, /records\/2026-\S+ \w+ [1-9]/);
  const inOld = async () => {
    assert.deepEqual([(await alice(kept(OLD))).text, await counted(OLD), (await alice(`test -e ${OWN}`)).code], [was, count, 1]);
    await finds();
  };
  const inNew = async () => {
    assert.deepEqual([(await alice(kept(OWN))).text, await counted(OWN), (await alice(`cat ${OLD}; ls ${OLD}.new`)).text.split('\n')[0]], [was, count, 'Everything of Records Room now lies in ~/.oma/records-room.']);
    await finds();
    assert.match((await alice(`ls ${ALL}/cache/index/*; ls ${OWN}/archive/areas/*`)).text, /index\.\d+\.sqlite[^]*records/);
    assert.equal((await alice(`ls ${OWN}/archive/areas/* | grep index`)).text, '');
  };
  const update = await alice('sh /releases/release/install');
  console.log(update.text);
  assert.equal(update.code, 0, update.text);
  assert.match(update.text, /Everything of Records Room now lies in ~\/\.oma\/records-room\. Nothing was copied, and nothing is lost\.\nUntil the next update you can go back to \S+: sh ~\/\.oma\/records-room\/program\/current\/install --back/);
  await inNew();
  assert.equal((await alice(`ls -d ${OWN}/tools ${OWN}/archive/copies.txt`)).text.match(/cannot/g)?.length, 2);
  assert.equal((await alice(`cat ${ALL}/config/copies.txt`)).text, `${OWN}/archive/copies`);
  proved('one command brings it into the new folder, and as many things are there as before');
  const state = await window('open');
  console.log(state.text);
  assert.match(state.text, /Passphrase for finch:[^]*COMPUTERS[^]*finch +Studio[^]*COPIES[^]*none yet/);
  proved('the passphrase of before opens the state, and nothing is asked anew');

  const install = 'sh ~/.oma/records-room/program/current/install';
  const config = `${ALL}/config/archive.txt`;
  assert.equal((await alice(`${install} --stop && echo ${OWN}/archive > ${config}`)).code, 0);
  const remove = await alice(`${install} --remove`);
  assert.deepEqual([remove.code, /^Nothing was changed: the archive lies in ~\/\.oma\/records-room\/data\/archive, which is inside/.test(remove.text), (await alice(`test -f ${OWN}/archive/key.pem && test -x ~/.local/bin/records`)).code], [1, true, 0], remove.text);
  proved('--remove changes nothing while the archive is named inside what it deletes');
  assert.equal((await alice(`mv ${OWN}/archive ${OWN}/aside && echo /nowhere > ${config}`)).code, 0);
  const away = await alice(`${install} --back`);
  assert.deepEqual([away.code, /^Nothing was changed: the archive is not in \/nowhere, which/.test(away.text), (await alice(`cat ${ALL}/config/copies.txt`)).text], [1, true, `${OWN}/archive/copies`], away.text);
  proved('--back changes nothing while the disk of a named archive is away');
  assert.equal((await alice(`mv ${OWN}/aside ${OWN}/archive && rm ${config} && ${install}`)).code, 0);

  const back = await alice('sh ~/.oma/records-room/program/current/install --back');
  console.log(back.text);
  assert.equal(back.code, 0, back.text);
  await inOld();
  assert.match((await alice('cat ~/.local/bin/records ~/.config/systemd/user/records-room.service')).text, /^(?![^]*\.oma)[^]*\.local\/lib\/records-room/);
  assert.equal((await alice(`cat ${OLD}/archive/copies.txt; ls -d ${OLD}/tools ${ALL}/cache ${ALL}/config/*`)).text.split('\n').filter((one) => !/cannot/.test(one)).join(), `${OLD}/archive/copies,${OLD}/tools`);
  proved('--back has the release before it start again, with everything where that one knows it');

}

/** What brings has things that wait when it is brought over, and on another computer the new folder is on another disk. */
async function waits() {
  const [plover, knot] = await Promise.all([computer('plover'), computer('knot', '--tmpfs', '/home/alice/.oma:exec,mode=777')]);
  for (const { alice, until } of [plover, knot]) {
    await alice(before);
    assert.equal((await alice('sh /releases/before/install')).code, 0);
    await until('nothing waits', `cat ${OLD}/note.json`, /"waits":[1-9]/, 180_000);
  }
  const waiting = (own: string) => `cd ${own} && cksum < key.pem && grep -o '"waits":[0-9]*' note.json`;
  const was = (await plover.alice(waiting(OLD))).text;
  const over = await plover.alice('sh /releases/release/install');
  console.log(over.text);
  assert.deepEqual([over.code, /now lies in ~\/\.oma\/records-room/.test(over.text)], [4, true]);
  assert.equal((await plover.alice(waiting(OWN))).text, was);
  await plover.until('the taker does not look again', `find ${OWN}/note.json -newer ${ALL}/program/started.json`, /note/, 120_000);
  assert.equal((await plover.alice(waiting(OWN))).text, was);
  const gone = await plover.alice('sh ~/.oma/records-room/program/current/install --remove');
  assert.match(gone.text, /^Records Room no longer runs on plover\.[^]*~\/\.oma\/records-room still holds the settings, the keys and what was said here and not brought yet, 1 MB\./, gone.text);
  proved('what waits on a computer without the archive goes along, and is named when the programs are taken away');

  const stood = (await knot.alice(waiting(OLD))).text;
  for (let times = 0; times < 2; times++) {
    const stays = await knot.alice('sh /releases/release/install');
    assert.deepEqual([stays.code, /Records Room stays in ~\/\.local\/share\/records-room, because ~\/\.oma\/records-room lies on another disk\. Nothing is lost\./.test(stays.text)], [4, true], stays.text);
    assert.deepEqual([(await knot.alice(waiting(OLD))).text, (await knot.services())[3]], [stood, 'active']);
  }
  proved('with the new folder on another disk it stays where it is');
}

/** One computer keeps the archive, one brings to it from the first day on, and one had an archive of its own before. */
async function together() {
  const [tern, gull, heron] = await Promise.all([computer('tern'), computer('gull'), computer('heron')]);
  const [at, elsewhere] = [tern, gull].map(({ id }) => execFileSync('docker', ['inspect', '--format', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', id], { encoding: 'utf8' }).trim());
  for (const { alice } of [tern, gull, heron]) assert.equal((await alice('mkdir -p ~/.config/areas ~/.t3/userdata && cp /releases/Halden.json ~/.config/areas/')).code, 0);
  for (const { alice } of [gull, heron]) assert.equal((await alice('cp /releases/t3/* ~/.t3/userdata/')).code, 0);
  assert.deepEqual((await Promise.all([tern, heron].map(({ alice }) => alice('sh /releases/release/install --store')))).map(({ code }) => code), [4, 4]);
  assert.match((await tern.window('open')).text, /It begins now/);
  const command = (text: string) => /: records (.*)$/m.exec(text)?.[1] ?? 'nothing';
  const alone = await gull.alice('sh /releases/release/install');
  console.log(alone.text);
  assert.equal(alone.code, 4, alone.text);
  assert.match(alone.text, /runs on gull\. What is said here waits here until it has joined\.\nNot joined yet\. /);
  assert.deepEqual([(await gull.services())[1], (await gull.alice('ls ~/.config/systemd/user | grep records')).text], ['inactive', 'records-room-taker.service']);
  proved('a computer without an archive starts what brings, and says what to type where the archive is');

  const early = await tern.alice(`~/.local/bin/records ${command(alone.text)}`);
  assert.match(early.text, /tern listens to nobody but itself yet/);
  const wrong = await tern.alice(`sh ~/.oma/records-room/program/current/install --address ${elsewhere}`);
  assert.deepEqual([wrong.code, wrong.text], [1, `Nothing was changed: ${elsewhere} is no address of this computer. It has: ${at}`]);
  assert.equal((await gull.alice(`sh /releases/release/install --address ${elsewhere}`)).code, 1);
  const listens = await tern.alice(`sh ~/.oma/records-room/program/current/install --address ${at}`);
  assert.deepEqual([listens.code, listens.text.includes(`The archive answers other computers at ${at}. `)], [0, true], listens.text);
  const [pid] = await tern.services();
  assert.equal((await tern.alice(`sh ~/.oma/records-room/program/current/install --address ${at}`)).code, 0);
  assert.equal((await tern.services())[0], pid);
  assert.equal((await tern.alice("cat /proc/net/tcp /proc/net/tcp6 | grep -c ':1CCD 0*:0000 0A'")).text, '2');
  proved('the archive listens at the one address that was named, which is one of its own, and nowhere else');

  for (const { alice } of [gull, heron]) {
    const added = await tern.alice(`~/.local/bin/records ${command((await alice('~/.local/bin/records join')).text)}`);
    const joined = await alice(`~/.local/bin/records ${command(added.text)}`);
    console.log(`${added.text}\n---\n${joined.text}`);
    assert.match(joined.text, /belongs to the archive on tern now/);
  }
  proved('two lines let each of them in, with no restart of the archive');
  const left = await heron.alice('sh /releases/newer/install');
  console.log(left.text);
  assert.match(left.text, /heron kept an archive itself before it joined another one\. [^]*runs on heron\.\nheron belongs to the archive on tern\.$/);
  assert.deepEqual([(await heron.services())[1], (await heron.alice(`ls ~/.config/systemd/user | grep records; ls ${OWN}/archive/key.pem`)).text], ['inactive', `records-room-taker.service\n${OWN}/archive/key.pem`]);
  assert.match((await heron.alice('sh /releases/newer/install --store')).text, /^Nothing was changed: this computer brings to the archive of another one/);
  proved('one that kept an archive itself stops it, and leaves it where it is');
  await Promise.all([gull, heron].map(({ until }) => until('records finds nothing', '~/.local/bin/records find start', /^Looked [^]*When does the pilot start\?/, 240_000)));
  assert.equal((await tern.services())[0], pid);
  proved('and `records find` answers on both, out of the one archive');
}

/** What Lena has before she installs anything. */
async function meaning() {
  const { as, alice } = await computer('lark');
  const installs = (more: string) => alice(`sh /releases/meaning/install --store ${more}`);
  const refused = [await installs('--model ~/bge.gguf'), await installs('--model')];
  assert.deepEqual(refused, [{ code: 1, text: 'Nothing was changed: /home/alice/bge.gguf is not there.' }, { code: 1, text: 'Say which file: sh install --store --model <file>' }]);
  assert.equal((await alice(`ls ${OWN}`)).code, 2);
  const missing = 'The search by meaning does not start here, so each question is searched by words alone. It needs OpenSSL 3 and libgomp, which an administrator installs, on Debian and Ubuntu with: ';
  await alice("echo model > '/home/alice/my bge.gguf'");
  const other = await alice("cd ~ && sh /releases/meaning/install --store --model 'my bge.gguf'");
  assert.deepEqual(other, { code: 1, text: `Nothing was changed: /home/alice/my bge.gguf is not the file that this release needs. It needs ${MODEL.name}, with the checksum ${MODEL.sum}` });
  assert.equal((await alice(`ls ${OWN}`)).code, 2);
  proved('another file for the search by meaning is refused before anything is written');
  const first = await installs('');
  assert.equal(first.code, 4, first.text);
  assert.ok(first.text.includes(missing), first.text);
  proved('it installs, and says what the search by meaning lacks here');
  assert.equal((await alice('XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user show --property=OOMPolicy --value records-room; XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user show --property=DefaultOOMPolicy --value')).text, 'continue\nstop');
  const line = first.text.split(missing)[1]!.split('\n')[0]!;
  const added = await as('root', `apt-get update > /dev/null && DEBIAN_FRONTEND=noninteractive ${line} --yes`);
  assert.equal(added.code, 0, added.text);
  const second = await installs('');
  assert.deepEqual([second.code, second.text.includes('search by meaning')], [4, false], second.text);
  proved('once that is there, it starts');
}

function laidBefore() {
  writeFileSync(join(scratch, 'Studio.json'), JSON.stringify({ area: 1, name: 'Studio', agents_on: ['this computer'] }));
  writeFileSync(join(scratch, 'count.mjs'), `import { globSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
for (const path of globSync('areas/**/*.sqlite').filter((one) => !one.includes('index.')).sort()) {
  const file = new DatabaseSync(path, { readOnly: true });
  for (const { name } of file.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name").all()) console.log(path, name, file.prepare('select count(*) as n from "' + name + '"').get().n);
}
`);
  writeFileSync(join(scratch, 'Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['gull', 'heron'], read_by: ['gull', 'heron'], recognise: { folders: ['/home/alice/returns'] } }));
  writeFileSync(join(scratch, 'one.jsonl'), `${JSON.stringify({ type: 'user', uuid: 'one', timestamp: '2026-12-15T08:30:00.000Z', cwd: '/home/alice/returns', message: { role: 'user', content: 'After the audit.' } })}\n`);
  const at = '2026-12-01T08:30:00.000Z';
  const t3 = openT3(join(scratch, 't3/statev2.sqlite'));
  t3.project('returns', 'Returns', '/home/alice/returns');
  t3.put('threads', { thread_id: 'thread', project_id: 'returns', title: 'The pilot', created_at: at, updated_at: at, payload_json: JSON.stringify({ id: 'thread', projectId: 'returns', title: 'The pilot', historyOrigin: 'native', branchPullRequest: null }) });
  t3.put('messages', { message_id: 'asks', thread_id: 'thread', run_id: 'run-1', role: 'user', streaming: 0, created_at: at, updated_at: at, payload_json: JSON.stringify({ id: 'asks', role: 'user', text: 'When does the pilot start?', createdBy: 'user', creationSource: 'web' }) });
  t3.close();
}

laidBefore();
execFileSync(process.execPath, ['install/pack.mjs', join(scratch, 'release'), ...process.env.LLAMA ? [process.env.LLAMA] : []], { stdio: ['ignore', 'ignore', 'inherit'] });
other('meaning', '0.1.1', 'src/store/programs/store.ts', (text) => text);
// Else each archive with a word in it would fetch the model.
rmSync(join(scratch, 'release/llama'), { recursive: true });
const at = (time: number) => ({ commit: { id: `${time}`.padEnd(40, 'a'), time } });
other('newer', '0.2.0', 'src/store/programs/store.ts', (text) => `${text}// newer\n`, at(2000));
// The same number, from an earlier commit and from no commit at all.
other('earlier-commit', '0.2.0', 'src/store/programs/store.ts', (text) => `${text}// earlier\n`, at(1000));
other('no-commit', '0.2.0', 'src/store/programs/store.ts', (text) => `${text}// none\n`, { commit: undefined, noCommit: 'packed from a folder without Git' });
other('new-form', '0.4.0', 'src/store/programs/store.ts', (text) => `${text}// forms\n`, { forms: { records: 2, index: 2, meaning: 1 } });
other('broken', '0.3.0', 'src/store/programs/store.ts', (text) => `throw new Error('broken');\n${text}`);
execFileSync('docker', ['build', '--quiet', '--tag', IMAGE, '-'], { input: LINUX, stdio: ['pipe', 'ignore', 'inherit'] });
const [, , only = 'all', commit] = process.argv;
if (commit) {
  const from = join(scratch, 'earlier');
  mkdirSync(from);
  execFileSync('tar', ['-x', '-C', from], { input: execFileSync('git', ['archive', commit], { maxBuffer: 1e9 }) });
  execFileSync(process.execPath, [join(from, 'install/pack.mjs'), join(scratch, 'before')], { stdio: 'ignore' });
  // A release of before packs a Node as it lies, and the accounts of that computer have to read it.
  chmodSync(join(scratch, 'before/node'), 0o755);
}
proved('packed');
const parts = [whole, changes, odd, withoutLeave, together, meaning, ...commit ? [updated, waits] : []].filter(({ name }) => only === 'all' || name === only);
assert.ok(parts.length);
const ends = await Promise.allSettled(parts.map((part) => part()));
for (const one of ends) if (one.status === 'rejected') {
  console.error(one.reason);
  process.exitCode = 1;
}
