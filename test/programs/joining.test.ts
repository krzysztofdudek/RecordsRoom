import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Agent, request } from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test, { after } from 'node:test';
import { archiveIn, CONFIG, named, OWN } from '../driver/home.ts';
import { hasChosen } from '../driver/person.ts';
import { aheadBy, freePort } from '../driver/program.ts';
import { INDEXES_AT_ONCE, startedStore } from '../driver/store.ts';
import { openT3 } from '../driver/t3.ts';
import { startedTaker } from '../driver/taker.ts';

const scratch = mkdtempSync(join(tmpdir(), 'joining-'));
// These tests start dozens of programs, and each would strip the types from the same files anew.
process.env.NODE_COMPILE_CACHE = join(scratch, 'compiled');
const running: { kill(): Promise<void> }[] = [];
after(async () => {
  // The last store holds the folder of the one before it.
  for (const one of running.reverse()) await one.kill();
  rmSync(scratch, { recursive: true, force: true });
});
const run = <T extends { kill(): Promise<void> }>(one: T) => { running.push(one); return one; };
/** An agent that runs these tests is not the one that asks here. */
const { T3CODE_THREAD_ID: _, CLAUDE_CODE_SESSION_ID: __, ...env } = process.env;

const card = (name: string, agents: string[]) => JSON.stringify({ area: 1, name, agents_on: agents, read_by: agents, recognise: { folders: [`/work/${name.toLowerCase()}`] } });
/** The home of somebody on this computer. Halden is for both laptops, Studio for kestrel and Garden for mill. */
function homeOf(name: string) {
  const home = join(scratch, name);
  named(home, basename(home), Object.fromEntries(([['Halden', ['kestrel', 'mill']], ['Studio', ['kestrel']], ['Garden', ['mill']]] as const).map(([area, agents]) => [area, JSON.parse(card(area, [...agents]))])));
  return home;
}
type Message = { thread: string; area: string; id: string; text: string; more?: object; at?: string };
const T3 = '.t3/userdata/statev2.sqlite';
function says(home: string, isNew: boolean, messages: Message[]) {
  const t3 = openT3(join(home, T3));
  const now = '2026-12-15T08:30:00.000Z';
  if (isNew) for (const area of ['halden', 'studio', 'garden']) t3.project(area, area, `/work/${area}`);
  for (const { thread, area, id, text, more, at = now } of messages) {
    t3.put('threads', { thread_id: thread, project_id: area, title: thread, created_at: now, updated_at: isNew ? now : '2026-12-16T08:30:00.000Z', payload_json: JSON.stringify({ id: thread, projectId: area, title: thread }) });
    t3.put('messages', { message_id: id, thread_id: thread, run_id: more ? null : 'run-1', role: 'user', streaming: 0, created_at: at, updated_at: at, payload_json: JSON.stringify({ id, role: 'user', text, createdBy: 'user', creationSource: 'web', ...more }) });
  }
  t3.close();
}
/** The shipped `records` of this computer, in this thread of T3, or typed by whoever it is. */
const records = (home: string, port: number, thread: string | undefined, ...typed: string[]) => new Promise<{ code: number; said: string }>((done) => {
  execFile(process.execPath, ['src/asker/programs/records.ts', home, '127.0.0.1', `${port}`, ...typed], { env: { ...env, HOME: home, ...thread === undefined ? {} : { T3CODE_THREAD_ID: thread } } }, (error, said) => done({ code: Number(error?.code ?? 0), said: said.trim() }));
});
/** A line to the store that stays open, with the key of this home behind a certificate that calls it kestrel. */
function lineOf(home: string, port: number) {
  const path = join(home, OWN, 'key.pem');
  const cert = execFileSync('openssl', ['req', '-x509', '-key', path, '-subj', '/CN=kestrel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const agent = new Agent({ keepAlive: true, maxSockets: 1, key: readFileSync(path), cert, rejectUnauthorized: false });
  return {
    says: async (name: string, body: object) => {
      const call = request({ agent, host: '127.0.0.1', port, path: `/1/${name}`, method: 'POST' });
      call.end(JSON.stringify(body));
      const [answer] = await once(call, 'response');
      let text = '';
      for await (const part of answer) text += part;
      return text;
    },
    close: () => agent.destroy(),
  };
}
/** What the store answers to these messages on one line. */
async function sends(home: string, port: number, messages: [string, object][]) {
  const line = lineOf(home, port);
  const answers: unknown[] = [];
  for (const [name, body] of messages) answers.push(JSON.parse(await line.says(name, body)));
  line.close();
  return answers;
}
const asks = (area: string, day: string, word: string) => ({ area, conversations: [], zone: 'UTC', day, question: { words: [word] } });
const finds = async (home: string, thread: string, ...words: string[]) => (await records(home, 1, thread, 'find', ...words)).said;
/** What `records` finds in Halden once the store does. The store takes a word in first, and makes its index right afterwards. */
async function until(home: string, port: number, day: string, thread: string, word: string, found: RegExp) {
  const line = lineOf(home, port);
  while (!found.test(await line.says('ask', asks('Halden', day, word)))) { /* it is asked again on the same line */ }
  line.close();
  return finds(home, thread, word);
}
/** Lets this computer in on harbor, and gives what was typed on it last. Each of the two lines is typed as the other computer shows it. */
async function joins(home: string, harbor: string, port: number, says = /^Not joined yet\. /) {
  const lineIn = ({ said }: { said: string }) => said.split(': records ')[1]?.split(' ') ?? [];
  const adds = await records(home, 1, undefined, 'join');
  assert.match(adds.said, says);
  assert.match(adds.said, /: records computers add (kestrel|mill) [\w-]{128}$/);
  const joining = lineIn(await records(harbor, port, undefined, ...lineIn(adds)));
  assert.match((await records(home, 1, undefined, ...joining)).said, /belongs to the archive on harbor now, and begins to bring within a minute\.$/m);
  return joining;
}

const battery = { text: 'The scanners need new batteries.', at: '2026-12-01T10:00:00.000Z' };
const dayOf = (moment: string) => moment.slice(0, 10);
const quick = (home: string, first?: string) => run(startedTaker(home, 1, 20, first));
const isThrough = ({ heard, waits, upTo }: Record<string, unknown>) => heard === 'heard' && waits === 0 && Object.keys(upTo as object).length === 2;
/** An archive on harbor, which these two have joined. Both takers run from the first day on, and keep what they read. */
async function joined(harbor: string, laptops: string[]) {
  const port = await freePort();
  hasChosen(archiveIn(harbor));
  mkdirSync(join(harbor, CONFIG));
  writeFileSync(join(harbor, CONFIG, 'address.txt'), `127.0.0.1:${port}\n`);
  const store = run(await startedStore(archiveIn(harbor), INDEXES_AT_ONCE));
  let joining: string[] = [];
  for (const { home, taker } of laptops.map((one) => ({ home: one, taker: quick(one) }))) {
    assert.equal((await taker.noted()).heard, 'away');
    joining = await joins(home, harbor, store.port);
    // It ends by itself, and the system starts it anew.
    assert.equal(await taker.ends(), 0);
  }
  const takers = laptops.map((home) => quick(home));
  for (const taker of takers) await taker.noted(undefined, isThrough);
  return { port, store, joining, takers };
}

test('two laptops join a running store that listens at a named address, and each brings and asks for its own areas alone', async () => {
  const [harbor, kestrel, mill, wren] = ['harbor', 'kestrel', 'mill', 'wren'].map(homeOf) as [string, string, string, string];
  says(kestrel, true, [{ thread: 'pilot', area: 'halden', id: 'asks', text: 'When does the pilot start?' }, { thread: 'poster', area: 'studio', id: 'blue', text: 'The poster of the pilot needs another blue.' }, { thread: 'copy', area: 'halden', id: 'copied', more: { creationSource: 'server' }, ...battery }]);
  says(mill, true, [{ thread: 'original', area: 'halden', id: 'first', ...battery }, { thread: 'roses', area: 'garden', id: 'cut', text: 'Cut the roses before the pilot.' }]);
  const { port, store, joining, takers } = await joined(harbor, [kestrel, mill]);
  const day = dayOf(store.now());

  const batteries = await until(kestrel, port, day, 'pilot', 'batteries', /new batteries/);
  assert.equal(batteries.split('new batteries').length, 2, batteries);
  assert.match(await until(mill, port, day, 'original', 'pilot', /start\?/), /When does the pilot start\?/);
  for (const [home, thread] of [[mill, 'original'], [mill, 'roses'], [kestrel, 'pilot']] as const) assert.doesNotMatch(await finds(home, thread, 'pilot'), /another blue/);
  const poster = await finds(kestrel, 'poster', 'pilot');
  assert.match(poster, /another blue/);
  assert.doesNotMatch(poster, /roses|start\?/);

  // The note and the store of a real taker, read by the real command.
  const { code, said } = await records(kestrel, 1, undefined, 'check');
  assert.match(said, /^Works\. Brought to harbor last: today, \d\d:\d\d\.$/m);
  assert.match(said.trimEnd(), /\nRecords Room \d+\.\d+\.\d+, on \S+ \S+ \S+\.$/);
  assert.equal(code, 0);

  // A key says which computer it is, and no name does.
  const things = [{ area: 'Studio', source: 't3', place: 'poster', id: 'messages/false', version: '1', text: '{}' }];
  for (const taker of takers) await taker.kill();
  const ask = asks('Studio', day, 'blue');
  const [, brought, asked] = await sends(mill, port, [['beat', { now: store.now() }], ['bring', { things }], ['ask', ask]]) as [object, object, { answer: { reason: string } }];
  assert.deepEqual([brought, asked.answer.reason], [{ said: 'taken', things: [{ said: 'not-allowed' }] }, 'not-allowed']);
  assert.match((await records(wren, 1, undefined, ...joining)).said, /^Nothing was changed\. harbor does not know this computer yet\. Type there: records computers add wren /);
  assert.deepEqual(await sends(wren, port, [['ask', ask]]), [{ said: 'no-key' }]);
});

test('on a day on which one laptop is off the other finds and hears of that, and what was said there comes in when it is back', async () => {
  const [harbor, kestrel, mill] = ['off/harbor', 'off/kestrel', 'off/mill'].map(homeOf) as [string, string, string];
  says(kestrel, true, [{ thread: 'pilot', area: 'halden', id: 'asks', text: 'When does the pilot start?' }, { thread: 'poster', area: 'studio', id: 'blue', text: 'The poster needs another blue.' }]);
  says(mill, true, [{ thread: 'original', area: 'halden', id: 'first', ...battery }, { thread: 'roses', area: 'garden', id: 'cut', text: 'Cut the roses.' }]);
  const { port, store, takers } = await joined(harbor, [kestrel, mill]);
  for (const taker of takers) await taker.kill();
  await store.kill();
  says(mill, false, [{ thread: 'original', area: 'halden', id: 'late', text: 'The scanners arrived at night.' }]);
  const next = run(await startedStore(archiveIn(harbor), aheadBy(1) + INDEXES_AT_ONCE));
  assert.notEqual(next.port, port);
  const day = dayOf(new Date(Date.parse(store.now()) + 24 * 60 * 60_000).toISOString());
  await quick(kestrel, aheadBy(1)).noted(undefined, isThrough);
  const away = await until(kestrel, port, day, 'pilot', 'scanners', /new batteries/);
  assert.doesNotMatch(away, /at night/);
  assert.match(away, /mill/);
  await quick(mill, aheadBy(1)).noted(undefined, isThrough);
  assert.doesNotMatch(await until(kestrel, port, day, 'pilot', 'scanners', /at night/), /could not be read/);
});

test('a laptop whose older release brought to an archive of its own brings everything again to the one it joins', async () => {
  const [harbor, kestrel] = ['updated/harbor', 'updated/kestrel'].map(homeOf) as [string, string];
  says(kestrel, true, [{ thread: 'pilot', area: 'halden', id: 'asks', text: 'When does the pilot start?' }]);
  hasChosen(archiveIn(kestrel));
  const own = run(await startedStore(archiveIn(kestrel)));
  const before = run(startedTaker(kestrel, own.port, 20));
  const isBrought = ({ heard, waits, upTo }: Record<string, unknown>) => heard === 'heard' && waits === 0 && Object.keys(upTo as object).length > 0;
  await before.noted(undefined, isBrought);
  await before.kill();
  await own.kill();
  // That release did not write to which archive it brought.
  const path = join(kestrel, OWN, 'note.json');
  const { store: _, ...note } = JSON.parse(readFileSync(path, 'utf8'));
  writeFileSync(path, JSON.stringify(note));

  const port = await freePort();
  hasChosen(archiveIn(harbor));
  mkdirSync(join(harbor, CONFIG));
  writeFileSync(join(harbor, CONFIG, 'address.txt'), `127.0.0.1:${port}\n`);
  const store = run(await startedStore(archiveIn(harbor), INDEXES_AT_ONCE));
  await joins(kestrel, harbor, store.port, /^kestrel keeps the archive itself\. /);
  await run(startedTaker(kestrel, 1, 20)).noted(undefined, (now) => isBrought(now) && 'store' in now);
  assert.match(await until(kestrel, port, dayOf(store.now()), 'pilot', 'pilot', /start\?|"looked":"(?!nobody)/), /When does the pilot start\?/);
});

test('at an address that is not one of its computer, and at all of them, a store listens to nobody else', async () => {
  const harbor = homeOf('alone');
  const port = await freePort();
  hasChosen(archiveIn(harbor));
  mkdirSync(join(harbor, CONFIG));
  writeFileSync(join(harbor, CONFIG, 'address.txt'), `0.0.0.0:${port}\n`);
  const store = run(await startedStore(archiveIn(harbor)));
  assert.match((await records(harbor, store.port, undefined, 'join')).said, /^alone keeps the archive itself\./);
  const line = connect(port, '127.0.0.1');
  const came = await new Promise((done) => { line.once('connect', () => done('let in')).once('error', ({ code }: NodeJS.ErrnoException) => done(code)); });
  line.destroy();
  assert.equal(came, 'ECONNREFUSED');
});

test('of the strangers at the address for others the oldest go, and those at the door for its own computer stay', async () => {
  const harbor = homeOf('flooded');
  const port = await freePort();
  hasChosen(archiveIn(harbor));
  mkdirSync(join(harbor, CONFIG));
  writeFileSync(join(harbor, CONFIG, 'address.txt'), `127.0.0.1:${port}\n`);
  const store = run(await startedStore(archiveIn(harbor)));
  const closed: string[] = [];
  const three = Promise.withResolvers<void>();
  const knocks = async (name: string, at: number) => {
    const line = connect(at, '127.0.0.1').resume().on('close', () => { if (closed.push(name) === 3) three.resolve(); }).on('error', () => { /* it closes, too */ });
    await once(line, 'connect');
    return line;
  };
  const lines = [await knocks('own', store.port)];
  for (let n = 0; n < 23; n++) lines.push(await knocks(`${n}`, port));
  await three.promise;
  assert.match((await records(harbor, store.port, undefined, 'find', 'pilot')).said, /./);
  assert.deepEqual(closed.sort(), ['0', '1', '2']);
  for (const line of lines) line.destroy();
});
