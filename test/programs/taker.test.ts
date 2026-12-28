import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { connect } from 'node:tls';
import { startedStore } from '../driver/store.ts';
import { openT3 } from '../driver/t3.ts';
import { startedTaker } from '../driver/taker.ts';
import { hasChosen } from '../driver/person.ts';

const scratch = mkdtempSync(join(tmpdir(), 'taker-'));
const running: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of running) await one.kill();
  rmSync(scratch, { recursive: true, force: true });
});
const card = JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'], recognise: { folders: ['~/work/returns'] } });
const line = (home: string, uuid: string) => `${JSON.stringify({ type: 'user', uuid, timestamp: '2026-12-15T08:30:00.000Z', cwd: `${home}/work/returns`, message: { role: 'user', content: `After the audit, ${uuid}.` } })}\n`;

const PLAN = Buffer.from('\x89PNG\r\n\x1a\n The plan of the hall.', 'latin1');
/** The home of somebody who works with T3 on kestrel, and before with Claude Code alone. T3 has one thread with two messages, and a picture was attached to one. Nobody can set back when a real file came, so its message is from long after that. */
function newHome(name: string) {
  const home = join(scratch, name);
  mkdirSync(join(home, '.config/areas'), { recursive: true });
  writeFileSync(join(home, '.config/areas/This computer.txt'), 'kestrel\n');
  writeFileSync(join(home, '.config/areas/Halden.json'), card);
  mkdirSync(join(home, '.claude/projects/returns'), { recursive: true });
  const path = join(home, '.claude/projects/returns/one.jsonl');
  writeFileSync(path, `${line(home, 'a')}{"type":"mode","mode":"plan"}\n`);
  const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
  const at = '2026-12-15T08:30:00.000Z';
  t3.project('returns', 'Returns', `${home}/work/returns`);
  t3.put('threads', { thread_id: 'thread', project_id: 'returns', title: 'The pilot', created_at: at, updated_at: at, payload_json: '{}' });
  t3.put('messages', { message_id: 'asks', thread_id: 'thread', run_id: 'run-1', role: 'user', streaming: 0, created_at: at, updated_at: at, payload_json: JSON.stringify({ id: 'asks', role: 'user', text: 'When does the pilot start?', createdBy: 'user', creationSource: 'web' }) });
  const later = '2999-01-01T00:00:00.000Z';
  t3.put('messages', { message_id: 'gives', thread_id: 'thread', run_id: 'run-1', role: 'user', streaming: 0, created_at: later, updated_at: later, payload_json: JSON.stringify({ id: 'gives', role: 'user', text: 'Here is the plan.', createdBy: 'user', creationSource: 'web', attachments: [{ type: 'image', id: 'thread-a7000000-0000-4000-8000-0000000000a1', name: 'plan.png', mimeType: 'image/png', sizeBytes: PLAN.length }] }) });
  t3.close();
  mkdirSync(join(home, '.t3/userdata/attachments'));
  writeFileSync(join(home, '.t3/userdata/attachments/thread-a7000000-0000-4000-8000-0000000000a1.png'), PLAN);
  return { home, path, own: join(home, '.local/share/records-room') };
}
const takerOf = (home: string, port = 1, minute?: number) => {
  const taker = startedTaker(home, port, minute);
  running.push(taker);
  return taker;
};
/** The certificate that the store shows, as a computer gets it when it joins. */
async function certificateAt(port: number) {
  const socket = connect({ port, host: '127.0.0.1', rejectUnauthorized: false });
  await once(socket, 'secureConnect');
  const { raw } = socket.getPeerCertificate();
  socket.destroy();
  return `-----BEGIN CERTIFICATE-----\n${raw.toString('base64')}\n-----END CERTIFICATE-----\n`;
}

test('the shipped taker copies before its computer has a name and has joined, and after a kill it brings what the program has deleted since', async () => {
  const { home, path, own } = newHome('first');
  const named = join(home, '.config/areas/This computer.txt');
  rmSync(named);
  const early = takerOf(home);
  const { heard, waits, t3: since } = await early.noted();
  assert.deepEqual([heard, Number(waits) > statSync(path).size], ['away', true]);
  assert.ok(since);
  // Whoever starts it says nothing of its limits, and it has the same number as before.
  assert.match(execFileSync('ps', ['-o', 'args=', '-p', `${early.pid}`], { encoding: 'utf8' }), /--max-semi-space-size=1 --max-old-space-size=192 /);
  await early.kill();
  rmSync(path);
  rmSync(join(home, '.t3'), { recursive: true });
  writeFileSync(named, 'kestrel\n');

  const folder = join(scratch, 'archive');
  mkdirSync(join(folder, '.config/areas'), { recursive: true });
  writeFileSync(join(folder, '.config/areas/This computer.txt'), 'harbor\n');
  writeFileSync(join(folder, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['kestrel'] }));
  hasChosen(folder);
  const orders = new DatabaseSync(join(folder, 'orders.sqlite'));
  orders.exec('create table keys (key text primary key, name text not null, takenback text) strict');
  orders.prepare('insert into keys values (?, ?, null)').run(createPublicKey(readFileSync(join(own, 'key.pem'), 'utf8')).export({ type: 'spki', format: 'der' }).toString('base64'), 'kestrel');
  orders.close();
  const store = await startedStore(folder);
  running.push(store);

  const stranger = takerOf(home, store.port);
  assert.equal((await stranger.noted()).heard, 'stranger');
  await stranger.kill();
  writeFileSync(join(own, 'store.pem'), await certificateAt(store.port));
  const joined = takerOf(home, store.port, 20);
  const then = await joined.noted(undefined, ({ waits }) => waits === 0);
  assert.deepEqual([then.heard, then.waits, then.trouble], ['heard', 0, { ofNoArea: [], unsure: [], noFolder: 0, missing: ['t3'], tooLong: 0, unread: 0, t3: { why: 'missing', since } }]);
  await joined.kill();
  assert.equal(await joined.log(), 'started\n');
  await store.kill();

  const area = join(folder, 'areas', readdirSync(join(folder, 'areas'))[0]!);
  const records = join(area, 'records');
  const ids = readdirSync(records).filter((name) => name.endsWith('.sqlite')).flatMap((name) => {
    const file = new DatabaseSync(join(records, name), { readOnly: true });
    const rows = file.prepare('select about from pieces').all() as { about: string }[];
    file.close();
    return rows.map(({ about }) => (JSON.parse(about) as { id: string }).id);
  });
  assert.deepEqual(ids.toSorted(), ['a', 'a+1', 'messages/asks', 'messages/gives', 'threads/thread/returns']);
  assert.deepEqual(readdirSync(join(area, 'files')).map((name) => readFileSync(join(area, 'files', name))), [PLAN]);
});

test('a second taker of the same person ends and says no word of why, and only the owner opens what the first one has', async () => {
  const { home, own } = newHome('second');
  const first = takerOf(home);
  await first.noted();
  const second = takerOf(home);
  assert.equal(await second.log(), 'a call failed\n');
  assert.equal(statSync(own).mode & 0o777, 0o700);
});

test('the shipped taker starts a tool that put down its file, and brings what it offers with its file, once', async () => {
  const { home, own } = newHome('tools');
  writeFileSync(join(home, '.config/areas/Halden.json'), JSON.stringify({ ...JSON.parse(card), sources: [{ kind: 'mail', on: 'this computer' }] }));
  const has = join(home, 'has.json');
  const plan = 'The plan of the hall.';
  const mail = { at: 4, from: 'halden-account', id: 'mail/1', version: 1, kind: 'mail', words: 'The one with the new doors.', files: [{ name: 'plan.txt', bytes: plan.length, sum: createHash('sha256').update(plan).digest('hex') }] };
  writeFileSync(has, JSON.stringify({ series: 'one', items: [mail], files: { 'mail/1 plan.txt': plan } }));
  mkdirSync(join(own, 'tools'), { recursive: true, mode: 0o755 });
  writeFileSync(join(own, 'tools/office.json'), JSON.stringify({ tool: 'the office', start: [process.execPath, resolve('test/driver/tool.ts'), has] }), { mode: 0o644 });
  hasChosen(home);
  const store = await startedStore(home);
  running.push(store);
  const taker = takerOf(home, store.port, 200);
  const { tools } = await taker.noted(undefined, (note) => note.tools !== undefined);
  assert.deepEqual(tools, { office: { series: 'one', here: 4, later: [] } });
  await taker.kill();
  const asked = readFileSync(`${has}.asked`, 'utf8').trim().split('\n').map((one) => JSON.parse(one).call as string);
  assert.deepEqual([asked[0], new Set(asked), asked.filter((one) => one === 'kept').length], ['items', new Set(['items', 'file', 'kept']), 1]);
});
