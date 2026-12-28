// Installs a release on a throwaway Linux computer, under an account without an administrator's rights. It needs Docker.
//   node test/sizes/installing.ts
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, linkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openT3 } from '../driver/t3.ts';

const IMAGE = 'records-room-linux';
/** In a container without rights over the computer around it systemd cannot lay these around polkit, and then does not start it. What polkit allows stays the same. */
const FILTERS = ['SystemCallFilter=', 'SystemCallArchitectures=', 'RestrictAddressFamilies=', 'RestrictNamespaces=no', 'RestrictRealtime=no', 'RestrictSUIDSGID=no', 'MemoryDenyWriteExecute=no', 'LockPersonality=no', 'ProtectClock=no', 'ProtectHostname=no', 'ProtectKernelModules=no', 'ProtectKernelLogs=no', 'ProtectKernelTunables=no', 'PrivateDevices=no'];
/** With polkit an account may say itself that its services start with the computer, and without it only an administrator may. */
const LINUX = `FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends systemd systemd-sysv dbus libpam-systemd polkitd procps && useradd -m lena && useradd -m ada
RUN mkdir /etc/systemd/system/polkit.service.d && printf '%s\\n' '[Service]' ${FILTERS.map((one) => `'${one}'`).join(' ')} > /etc/systemd/system/polkit.service.d/container.conf
STOPSIGNAL SIGRTMIN+3
CMD ["/sbin/init"]`;
/** With these systemd runs in a container without such rights. */
const SYSTEMD = ['--cgroupns=private', '--security-opt', 'writable-cgroups=true', '--tmpfs', '/run', '--tmpfs', '/run/lock', '--tmpfs', '/tmp'];
const OWN = '/home/lena/.local/share/records-room';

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
function other(name: string, version: string, path: string, change: (text: string) => string) {
  const folder = join(scratch, name);
  cpSync(join(scratch, 'release'), folder, { recursive: true, filter: (from) => !from.endsWith('/node') });
  linkSync(join(scratch, 'release/node'), join(folder, 'node'));
  writeFileSync(join(folder, path), change(readFileSync(join(folder, path), 'utf8')));
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ version, sum: version.replaceAll('.', '').padEnd(64, '0') }));
}

async function computer(name: string) {
  const id = `records-room-${name}-${process.pid}`;
  names.push(id);
  const { status, stderr } = spawnSync('docker', ['run', '--detach', ...SYSTEMD, '--hostname', `${name}.example`, '--name', id, '--volume', `${scratch}:/releases:ro`, IMAGE], { encoding: 'utf8' });
  if (status) throw new Error(/security-opt/.test(stderr) ? `This Docker is too old: it does not know writable-cgroups.\n${stderr}` : `${id} does not start: ${stderr}`);
  const as = (who: string, command: string) => new Promise<{ code: number; text: string }>((done) => {
    execFile('docker', ['exec', '--user', who, '--env', `HOME=/home/${who}`, id, 'sh', '-c', command], { encoding: 'utf8' }, (error, out, wrong) => done({ code: error ? Number(error.code) : 0, text: `${out}${wrong}`.trim() }));
  });
  const until = async (what: string, command: string, like: RegExp, within = 60_000) => {
    let last = '';
    for (const end = performance.now() + within; performance.now() < end; await sleep(250)) if (like.test(last = (await as('lena', command)).text)) return last;
    throw new Error(`${what}: ${last}\n${(await as('lena', `cat ${OWN}/note.json; ls -R ${OWN}`)).text}\n${(await as('root', 'journalctl --no-pager -n 10')).text}`);
  };
  const isUp = () => until('the computer does not start', 'systemctl is-system-running', /running|degraded/);
  await isUp();
  return { id, as, until, isUp, lena: (command: string) => as('lena', command), services: async () => (await as('lena', 'XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user show --property=ActiveState --property=MainPID --value records-room records-room-taker')).text.split(/\s+/) };
}

async function whole() {
  const { id, as, until, isUp, lena, services } = await computer('harbor');
  // Before the first start: a card, a message in T3, and a conversation of Claude Code that T3 does not know.
  await lena(`mkdir -p ~/.config/areas ~/.claude/projects/returns ~/.t3/userdata && cp /releases/Studio.json ~/.config/areas/ && cp /releases/one.jsonl ~/.claude/projects/returns/ && cp /releases/t3/* ~/.t3/userdata/`);
  const first = await lena('sh /releases/release/install --store');
  console.log(first.text);
  assert.equal(first.code, 0);
  assert.match(first.text, /called harbor[^]*runs on harbor, under your name/);
  const [pid, up, takerPid, takerUp] = await services();
  assert.deepEqual([up, takerUp], ['active', 'active']);
  proved('one command installs it, and asks nothing');

  const again = await lena('sh /releases/release/install --store');
  assert.deepEqual([again.code, await services()], [0, [pid, up, takerPid, takerUp]]);
  proved('a second time changes nothing, and nothing is started anew');

  assert.equal((await as('ada', `cat ${OWN}/key.pem ${OWN}/archive/key.pem; ls ${OWN} ${OWN}/archive /home/lena/.local/lib/records-room`)).text.match(/Permission denied/g)?.length, 5);
  assert.doesNotMatch((await as('root', `find ${OWN} /home/lena/.local/lib/records-room -maxdepth 0 -perm /077`)).text, /./);
  assert.match((await lena('XDG_RUNTIME_DIR=/run/user/$(id -u) systemctl --user list-timers --all; crontab -l 2>&1')).text, /0 timers listed/);
  proved('another account opens nothing, and no timer stands');

  // A taker trusts a card only once it saw it twice, a minute apart.
  await until('records does not say what is missing', '~/.local/bin/records find start', /has not set the archive up yet\. Tell them: records open/, 120_000);
  assert.equal((await lena(`ls ${OWN}/archive/areas`)).code, 2);
  assert.deepEqual([(await lena('CLAUDECODE=1 ~/.local/bin/records open')).code, (await lena('~/.local/bin/records open < /dev/null')).code], [4, 4]);
  const window = (word: string) => lena(`(sleep 3; printf 'crate on the quay\\r'; sleep 5) | script -qec '$HOME/.local/bin/records ${word}' /dev/null`);
  const chosen = await window('open');
  console.log(chosen.text);
  assert.match(chosen.text, /This archive is new and empty\.[^]*Passphrase:[^]*It begins now/);
  assert.doesNotMatch(chosen.text, /quay/);
  proved('nothing comes in and no agent may open it, until a passphrase is chosen in a window');
  const finds = async () => assert.match(await until('records finds nothing', '~/.local/bin/records find start', /When does the pilot start\?/, 180_000), /^Looked /);
  // What the person reads on the way there, each line once.
  const onTheWay: string[] = [];
  for (const end = performance.now() + 180_000; performance.now() < end && !/^Looked through/.test(onTheWay.at(-1) ?? ''); await sleep(1_000)) {
    const head = (await lena('~/.local/bin/records find start')).text.split('\nWhat follows')[0]!;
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
}

async function changes() {
  const { lena, services } = await computer('wren');
  const states = async () => (await services()).filter((one) => /^[a-z]/.test(one));
  assert.equal((await lena('sh /releases/release/install --store')).code, 0);
  const newer = await lena('sh /releases/newer/install');
  assert.match(newer.text, /Records Room 0\.2\.0 runs on wren/);
  assert.match((await lena('readlink ~/.local/lib/records-room/current')).text, /^0\.2\.0-/);
  proved('a newer release takes its place, with the store');
  const broken = await lena('sh /releases/broken/install');
  assert.deepEqual([broken.code, /0\.3\.0 did not start\. wren goes on with the one before/.test(broken.text)], [1, true]);
  assert.match((await lena('readlink ~/.local/lib/records-room/current')).text, /^0\.2\.0-/);
  assert.deepEqual(await states(), ['active', 'active']);
  proved('one that does not start gives way to the one before');

  assert.equal((await lena('sh /releases/newer/install --stop')).code, 0);
  assert.deepEqual(await states(), ['inactive', 'inactive']);
  assert.equal((await lena('sh /releases/newer/install')).code, 0);
  assert.deepEqual(await states(), ['active', 'active']);
  proved('stopped, and started again');

  const kept = `cd ${OWN} && cat key.pem archive/key.pem | cksum && ls archive`;
  const before = await lena(kept);
  const gone = await lena('sh ~/.local/lib/records-room/current/install --remove');
  assert.match(gone.text, /stay in \/home\/lena\/\.local\/share\/records-room$/);
  assert.equal((await lena(kept)).text.split('\n')[0], before.text.split('\n')[0]);
  assert.equal((await lena('ls ~/.local/lib ~/.config/systemd/user | grep -i records; pgrep -u lena node')).text, '');
  assert.equal((await lena('sh /releases/newer/install --store')).code, 0);
  assert.equal((await lena(kept)).text.split('\n')[0], before.text.split('\n')[0]);
  proved('taken away it leaves the archive and the key, and goes on with them when it comes back');
}

/** What the first update must not get wrong, and what is said before anything is written. */
async function odd() {
  const { as, lena, services } = await computer('kestrel');
  const lib = '~/.local/lib/records-room';
  const nothing = async () => assert.equal((await as('root', 'ls -A /home/lena/.local /home/lena/.config 2>/dev/null')).text, '');
  const foreign = await as('root', 'HOME=/home/lena sh /releases/release/install --store');
  assert.deepEqual([foreign.code, foreign.text], [1, 'Nothing was changed: /home/lena is not the home of root. Type it as whoever it is for.']);
  await nothing();
  await lena(`(/releases/release/node -e "require('net').createServer().listen(7373)" & echo $! > /tmp/other) > /dev/null 2>&1; sleep 1`);
  const taken = await lena('sh /releases/release/install --store');
  assert.deepEqual([taken.code, /^Another program has port 7373/.test(taken.text)], [1, true], taken.text);
  await nothing();
  await lena('kill $(cat /tmp/other)');
  proved('nothing is written for another account, nor when the port is taken, and both are named');

  const first = await lena('sh /releases/release/install --store');
  assert.equal(first.code, 0, first.text);
  assert.match(first.text, /\/home\/lena\/\.local\/bin is not on your PATH[^]*\/home\/lena\/\.local\/bin\/records open$/);
  assert.doesNotMatch((await lena('PATH="$HOME/.local/bin:$PATH" sh /releases/release/install --store')).text, /PATH/);
  const running = async () => {
    const [store, , taker] = await services();
    return (await lena(`readlink /proc/${store}/exe /proc/${taker}/exe`)).text.split('\n').map((path) => path.split('/').at(-2)!.split('-')[0]);
  };
  /** Ends the installer in the moment after it moved the link. */
  const cut = (release: string, version: string) => lena(`sh /releases/${release}/install & pid=$!; until readlink ${lib}/current | grep -q '^${version}-'; do :; done; kill -9 $pid`);
  await cut('newer', '0.2.0');
  assert.deepEqual([(await lena(`readlink ${lib}/current`)).text.split('-')[0], await running()], ['0.2.0', ['0.1.0', '0.1.0']]);
  assert.equal((await lena('sh /releases/newer/install')).code, 0);
  assert.deepEqual(await running(), ['0.2.0', '0.2.0']);
  proved('an update that was cut is carried out the next time');
  await cut('broken', '0.3.0');
  const broken = await lena('sh /releases/broken/install');
  assert.deepEqual([broken.code, /0\.3\.0 did not start\. kestrel goes on with the one before/.test(broken.text), await running()], [1, true, ['0.2.0', '0.2.0']], broken.text);
  proved('and one that was cut and does not start still gives way to the one that ran');
}

async function withoutLeave() {
  const { as, lena } = await computer('mill');
  await as('root', 'systemctl mask --now polkit; rm -f /usr/share/polkit-1/actions/org.freedesktop.login1.policy');
  const alone = await lena('sh /releases/release/install --store');
  assert.deepEqual([alone.code, /Nothing was started[^]*loginctl enable-linger lena/.test(alone.text)], [1, true], alone.text);
  // As if she had signed in.
  await as('root', 'systemctl start user@$(id -u lena)');
  const { code, text } = await lena('sh /releases/release/install --store');
  assert.deepEqual([code, /runs on mill[^]*starts when you sign in[^]*loginctl enable-linger lena/.test(text)], [0, true], text);
  proved('where a computer does not let an account start services by itself, the installer says so and what to type');
}

/** What Lena has before she installs anything. */
function before() {
  writeFileSync(join(scratch, 'Studio.json'), JSON.stringify({ area: 1, name: 'Studio', agents_on: ['this computer'] }));
  writeFileSync(join(scratch, 'one.jsonl'), `${JSON.stringify({ type: 'user', uuid: 'one', timestamp: '2026-12-15T08:30:00.000Z', cwd: '/home/lena/returns', message: { role: 'user', content: 'After the audit.' } })}\n`);
  const at = '2026-12-01T08:30:00.000Z';
  const t3 = openT3(join(scratch, 't3/statev2.sqlite'));
  t3.project('returns', 'Returns', '/home/lena/returns');
  t3.put('threads', { thread_id: 'thread', project_id: 'returns', title: 'The pilot', created_at: at, updated_at: at, payload_json: JSON.stringify({ id: 'thread', projectId: 'returns', title: 'The pilot' }) });
  t3.put('messages', { message_id: 'asks', thread_id: 'thread', run_id: 'run-1', role: 'user', streaming: 0, created_at: at, updated_at: at, payload_json: JSON.stringify({ id: 'asks', role: 'user', text: 'When does the pilot start?', createdBy: 'user', creationSource: 'web' }) });
  t3.close();
}

before();
execFileSync(process.execPath, ['install/pack.mjs', join(scratch, 'release')], { stdio: 'ignore' });
other('newer', '0.2.0', 'src/store/programs/store.ts', (text) => `${text}// newer\n`);
other('broken', '0.3.0', 'src/store/programs/store.ts', (text) => `throw new Error('broken');\n${text}`);
execFileSync('docker', ['build', '--quiet', '--tag', IMAGE, '-'], { input: LINUX, stdio: ['pipe', 'ignore', 'inherit'] });
proved('packed');
const ends = await Promise.allSettled([whole(), changes(), odd(), withoutLeave()]);
for (const one of ends) if (one.status === 'rejected') {
  console.error(one.reason);
  process.exitCode = 1;
}
