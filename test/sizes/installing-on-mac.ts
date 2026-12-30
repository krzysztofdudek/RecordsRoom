// Installs a release on this Mac for an invented person, whose home is a temporary folder. launchd runs it under the name `records-room-trial`, which is taken away at the end.
//   node test/sizes/installing-on-mac.ts [<commit whose release kept everything in the old folders>]
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { constants, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { archiveIn, CONFIG } from '../driver/home.ts';
import { hasChosen } from '../driver/person.ts';
import { freePort } from '../driver/program.ts';
import { startedStore } from '../driver/store.ts';
import { openT3 } from '../driver/t3.ts';

assert.equal(process.platform, 'darwin', 'This needs a Mac.');
const TRIAL = 'records-room-trial';
const target = `gui/${userInfo().uid}/${TRIAL}`;
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'installing-')));
const home = join(scratch, 'kestrel');
const all = join(home, '.oma/records-room');
const own = join(all, 'data');
const old = join(home, '.local/share/records-room');
const [, , commit] = process.argv;
const began = performance.now();
const proved = (what: string) => console.log(`${((performance.now() - began) / 1000).toFixed(0).padStart(3)} s  ${what}`);

/** Nothing of the person whose Mac this is: another name in launchd, and the home that HOME names. */
function release(name: string, version: string, change = (text: string) => text) {
  const folder = join(scratch, name);
  const isPacked = ['release', 'before'].includes(name);
  if (!isPacked) cpSync(join(scratch, 'release'), folder, { recursive: true });
  const edit = (path: string, does: (text: string) => string) => {
    const before = readFileSync(join(folder, path), 'utf8');
    const text = does(before);
    assert.ok(text !== before || does === change, path);
    writeFileSync(join(folder, path), text);
  };
  if (isPacked) {
    edit('install.ts', (text) => text.replace('const isOwnHome = home === userInfo().homedir;', 'const isOwnHome = true;'));
    edit('macos/services.ts', (text) => text.replaceAll('records-room-taker', TRIAL));
    edit('macos/records-room-taker.plist', (text) => text.replaceAll('records-room-taker', TRIAL));
    renameSync(join(folder, 'macos/records-room-taker.plist'), join(folder, `macos/${TRIAL}.plist`));
  }
  if (name !== 'before') edit('src/taker/programs/taker.ts', change);
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ version, sum: version.replaceAll('.', '').padEnd(64, '0') }));
}
const types = (as: string, program: string, ...typed: string[]) => new Promise<{ code: number; text: string }>((done) => {
  execFile(program, typed, { env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: as } }, (error, out, wrong) => done({ code: Number(error?.code ?? 0), text: `${out}${wrong}`.trim() }));
});
const installs = (name: string, ...how: string[]) => types(home, 'sh', join(scratch, name, 'install'), ...how);
const records = (...typed: string[]) => types(home, join(home, '.local/bin/records'), ...typed);
const state = () => spawnSync('launchctl', ['print', target], { encoding: 'utf8' }).stdout;
const pid = () => Number(/^\s*pid = (\d+)$/m.exec(state())?.[1] ?? 0);
async function until<T>(what: string, does: () => T | Promise<T>, within = 30_000): Promise<NonNullable<T>> {
  for (const end = performance.now() + within; performance.now() < end; await sleep(250)) {
    const got = await does();
    if (got) return got;
  }
  throw new Error(`${what}\n${state()}`);
}
function endTrial() {
  spawnSync('launchctl', ['bootout', target], { stdio: 'ignore' });
  for (let n = 0; n < 100 && state(); n++) spawnSync('sleep', ['0.2']);
}

const programs: { kill(): Promise<void> }[] = [];
if (state()) {
  rmSync(scratch, { recursive: true });
  throw new Error(`launchd knows this name already, so nothing was tried. If a trial that was killed left it: launchctl bootout ${target}`);
}
// Also when it is ended from outside.
process.on('exit', () => {
  endTrial();
  rmSync(scratch, { recursive: true, force: true });
  console.log(state() ? `launchd still knows it. This takes it away: launchctl bootout ${target}` : `launchd knows no ${TRIAL} any more.`);
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => process.exit(128 + constants.signals[signal]));
try {
  const harbor = join(scratch, 'harbor');
  for (const [at, name] of [[home, 'kestrel'], [harbor, 'harbor']] as const) {
    mkdirSync(join(at, '.oma/areas'), { recursive: true });
    writeFileSync(join(at, '.oma/areas/This computer.txt'), `${name}\n`);
    writeFileSync(join(at, '.oma/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/work/returns'] } }));
  }
  mkdirSync(join(home, 'Library/Logs'), { recursive: true });
  const day = '2026-12-01T08:30:00.000Z';
  const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
  t3.project('returns', 'Returns', '/work/returns');
  t3.put('threads', { thread_id: 'thread', project_id: 'returns', title: 'The pilot', created_at: day, updated_at: day, payload_json: JSON.stringify({ id: 'thread', projectId: 'returns', title: 'The pilot' }) });
  t3.put('messages', { message_id: 'asks', thread_id: 'thread', run_id: 'run-1', role: 'user', streaming: 0, created_at: day, updated_at: day, payload_json: JSON.stringify({ id: 'asks', role: 'user', text: 'When does the pilot start?', createdBy: 'user', creationSource: 'web' }) });
  t3.close();
  execFileSync(process.execPath, ['install/pack.mjs', join(scratch, 'release')], { stdio: 'ignore' });
  release('release', '0.1.0');
  release('newer', '0.2.0', (text) => `${text}// newer\n`);
  release('broken', '0.3.0', (text) => `throw new Error('broken');\n${text}`);
  if (commit) {
    // That release knows the cards only where they lay before.
    cpSync(join(home, '.oma/areas'), join(home, '.config/areas'), { recursive: true });
    const from = join(scratch, 'earlier');
    mkdirSync(from);
    execFileSync('tar', ['-x', '-C', from], { input: execFileSync('git', ['archive', commit], { maxBuffer: 1e9 }) });
    execFileSync(process.execPath, [join(from, 'install/pack.mjs'), join(scratch, 'before')], { stdio: 'ignore' });
    release('before', '0.0.9');
  }
  hasChosen(archiveIn(harbor));
  mkdirSync(join(harbor, CONFIG), { recursive: true });
  writeFileSync(join(harbor, CONFIG, 'address.txt'), `127.0.0.1:${await freePort()}\n`);
  proved('packed');

  if (commit) {
    const earlier = await installs('before');
    assert.equal(earlier.code, 0, earlier.text);
    await until('nothing waits', () => existsSync(join(old, 'note.json')), 120_000);
    const key = readFileSync(join(old, 'key.pem'), 'utf8');
    const log = join(home, 'Library/Logs', `${TRIAL}.log`);
    assert.ok(existsSync(log));
    const over = await installs('release');
    console.log(over.text);
    assert.match(over.text, /Everything of Records Room now lies in ~\/\.oma\/records-room\. [^]*go back to 0\.0\.9: /);
    assert.deepEqual([readFileSync(join(own, 'key.pem'), 'utf8') === key, statSync(old).isFile(), existsSync(log), existsSync(join(all, 'program', `${TRIAL}.log`))], [true, true, false, true]);
    const back = await installs('release', '--back');
    assert.deepEqual([back.code, existsSync(own), readFileSync(join(old, 'key.pem'), 'utf8') === key, pid() > 0], [0, false, true, true], back.text);
    assert.equal((await installs('release')).code, 4);
    assert.equal(readFileSync(join(own, 'key.pem'), 'utf8'), key);
    proved('what an earlier release laid elsewhere is brought into the one folder with its log, back, and there again');
  }
  const first = await installs('release');
  proved('installed');
  console.log(first.text);
  // In place, and it waits to be joined.
  assert.equal(first.code, 4, first.text);
  assert.match(first.text, /runs on kestrel\. What is said here waits here[^]*Not joined yet\. [^]*It starts when you sign in\.\nrecords check says:\nNot joined yet\. /);
  const before = await until('nothing runs', pid);
  assert.equal((await installs('release')).code, 4);
  assert.equal(pid(), before);
  proved('one command installs it, and a second time starts nothing anew');
  assert.match(execFileSync('ps', ['-o', 'args=', '-p', `${before}`], { encoding: 'utf8' }), /--max-old-space-size=192/);
  assert.match(execFileSync('tmutil', ['isexcluded', all], { encoding: 'utf8' }), /^\[Excluded\]/);
  assert.equal(execFileSync('find', [all, '-maxdepth', '0', '-perm', '+077'], { encoding: 'utf8' }), '');
  assert.equal(execFileSync('find', [own, '-perm', '+077'], { encoding: 'utf8' }), '');
  proved('it runs within its limits, Time Machine passes its folder over, and only its owner opens it');

  const store = await startedStore(archiveIn(harbor));
  programs.push(store);
  const lineIn = (text: string) => /type: records (.*)$/m.exec(text)?.[1]?.split(' ') ?? [];
  const added = await types(harbor, process.execPath, 'src/asker/programs/records.ts', harbor, '127.0.0.1', `${store.port}`, ...lineIn((await records('join')).text));
  const joined = await records(...lineIn(added.text));
  assert.match(joined.text, /belongs to the archive on harbor now/, `${added.text}\n${joined.text}`);
  // It hears of that at its next look, which is within a minute.
  await until('it does not start anew', () => pid() && pid() !== before, 90_000);
  proved('it ends itself once it has joined, and launchd starts it anew');
  await until('records finds nothing', async () => /^Looked [^]*When does the pilot start\?/.test((await types(home, '/usr/bin/env', 'T3CODE_THREAD_ID=thread', join(home, '.local/bin/records'), 'find', 'start')).text), 200_000);
  proved('what T3 had is in the archive, and `records find` answers here');

  const running = () => /\/(0\.\d\.0)-/.exec(spawnSync('lsof', ['-a', '-p', `${pid()}`, '-d', 'txt', '-Fn'], { encoding: 'utf8' }).stdout)?.[1];
  assert.equal((await installs('newer')).code, 0);
  assert.equal(running(), '0.2.0');
  const broken = await installs('broken');
  assert.deepEqual([broken.code, /0\.3\.0 did not start\. kestrel goes on with the one before/.test(broken.text), running()], [1, true, '0.2.0'], broken.text);
  proved('a newer release takes its place, and one that does not start gives way to it');

  assert.equal((await installs('newer', '--stop')).code, 0);
  assert.deepEqual([state(), readdirSync(join(home, 'Library/LaunchAgents'))], ['', []]);
  assert.equal((await installs('newer')).code, 0);
  assert.equal(running(), '0.2.0');
  assert.equal((await installs('newer', '--remove')).code, 0);
  assert.deepEqual([state(), readdirSync(join(home, 'Library/LaunchAgents')), existsSync(join(all, 'program')), existsSync(join(own, 'key.pem'))], ['', [], false, true]);
  proved('stopped, started again, and taken away without its key and what waits');
} finally {
  for (const one of programs.reverse()) await one.kill();
}
