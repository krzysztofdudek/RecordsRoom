import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { takerWith } from '../../../../sim/ports/asker/asking/own-taker.ts';
import { keyIn } from '../../../../src/both/line/adapters/store-line/key.ts';
import { tlsLine } from '../../../../src/both/line/adapters/store-line/tls.ts';
import { certificateOf, publicHalf } from '../../../../src/both/line/domain/certificate.ts';
import { systemChance } from '../../../../src/both/time/adapters/chance/system.ts';
import { systemClock } from '../../../../src/both/time/adapters/clock/system.ts';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { takerAt } from '../../../../src/asker/asking/adapters/own-taker/socket.ts';
import type { Proposing } from '../../../../src/both/answers/offers.ts';
import { ask, type OwnTaker, type Whose } from '../../../../src/asker/asking/offers.ts';
import { ordersIn } from '../../../../src/store/person/adapters/orders/file.ts';
import { startedStore } from '../../../driver/store.ts';
import { openT3 } from '../../../driver/t3.ts';
import { startedTaker } from '../../../driver/taker.ts';
import { hasChosen } from '../../../driver/person.ts';

const AWAY = '2026-12-15T07:50:00.000Z';
const KNOWN: Record<string, Whose> = { scanner: { area: 'Halden' }, letter: { area: 'Studio', away: AWAY }, fresh: { isNew: true }, held: { isUnread: true }, stranger: {}, open: { area: 'Halden', mayRead: true }, shut: { area: 'Studio', mayRead: false }, unknown: { area: 'Halden', refused: { said: 'no-key' } }, over: { area: 'Halden', refused: { said: 'key-taken-back', at: AWAY } }, other: { area: 'Halden', refused: { said: 'stranger' } } };
const whoseIs = async (names: string[]) => KNOWN[names.find((name) => name in KNOWN) ?? 'stranger']!;

const WAITS = {
  called: ['Cabinet'], proposed: { at: AWAY, areas: { 'session/1': 'Studio', 'session/2': null } },
  things: [
    { id: { outside: 'session/1' }, kind: 'conversation', program: { outside: 'Codex' }, said: AWAY, group: 1, to: 'Studio', folder: { outside: '~/studio' }, title: { outside: 'The till' }, computer: { outside: 'finch' } },
    { id: { outside: 'session/2' }, kind: 'project', stays: true as const, to: null },
  ],
};
const older = {
  waits: async (isWhole: boolean) => isWhole ? WAITS : { ...WAITS, things: WAITS.things.slice(1) },
  proposes: async (lines: Proposing[]) => lines.length > 1 ? { isNew: true } : 'id' in lines[0]! ? { not: { line: lines[0].line, why: 'id', what: lines[0].id } } : { proposed: { areas: { Studio: 1 }, stay: 0, of: 2 } },
};

/** `make` gives the taker of a computer, and what ends it. */
function contract(side: string, make: () => Promise<{ taker: OwnTaker; end(): Promise<void> }>) {
  test(`${side} own-taker: tells the area of a conversation by any of its names, that it has just started, and since when the store is away`, async () => {
    const { taker } = await make();
    assert.deepEqual([await taker.whoseIs(['scanner']), await taker.whoseIs(['7f3a', 'letter']), await taker.whoseIs(['fresh']), await taker.whoseIs(['held']), await taker.whoseIs(['nobody']), await taker.whoseIs([])], [{ area: 'Halden' }, { area: 'Studio', away: AWAY }, { isNew: true }, { isUnread: true }, {}, {}]);
  });
  test(`${side} own-taker: tells whether the store lets this computer read the area, or what it said in place of that`, async () => {
    const { taker } = await make();
    for (const name of ['open', 'shut', 'unknown', 'over', 'other']) assert.deepEqual(await taker.whoseIs([name]), KNOWN[name]);
  });
  test(`${side} own-taker: tells what waits in an older archive, whole or without its words, and takes a proposal or says which line it cannot take`, async () => {
    const { taker } = await make();
    assert.deepEqual([await taker.waits(true), await taker.waits(false)], [WAITS, { ...WAITS, things: WAITS.things.slice(1) }]);
    const [group, id] = [{ line: 1, group: 1, area: 'Studio' }, { line: 3, id: 'session/9', area: null }];
    assert.deepEqual([await taker.proposes([group]), await taker.proposes([id]), await taker.proposes([group, id])], [{ proposed: { areas: { Studio: 1 }, stay: 0, of: 2 } }, { not: { line: 3, why: 'id', what: 'session/9' } }, { isNew: true }]);
  });
  test(`${side} own-taker: none that runs is away`, async () => {
    const { taker, end } = await make();
    await end();
    assert.deepEqual([await taker.whoseIs(['scanner']), await taker.waits(true), await taker.proposes([])], ['away', 'away', 'away']);
  });
}

contract('simulated', async () => {
  let isThere = true;
  return { taker: takerWith(() => isThere ? { whoseIs, older } : undefined), end: async () => { isThere = false; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'taker-'));
const doors: Server[] = [];
const running: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of running) await one.kill();
  for (const door of doors) door.close();
  rmSync(scratch, { recursive: true, force: true });
});
let ways = 0;
/** What answers at a socket file as the taker does: `said` is the line that goes back. */
const listening = async (said: (asked: unknown) => Promise<string>) => {
  const path = join(scratch, `${++ways}.sock`);
  const door = createServer((line) => { line.on('error', () => { /* whoever asked is gone */ }).once('data', (text) => { void said(JSON.parse(String(text))).then((all) => { line.end(all); }); }); });
  doors.push(door);
  await new Promise<void>((open) => { door.listen({ path }, open); });
  return { path, end: () => new Promise<void>((over) => { door.close(() => over()); }) };
};
const { clock, pass } = (() => { const time = movedTime(); return { clock: time.clock('2026-12-15T08:30:00.000Z'), pass: time.pass }; })();
contract('real', async () => {
  const { path, end } = await listening(async (asked) => {
    const { older: word, isWhole, lines } = asked as { older?: string; isWhole: boolean; lines: Proposing[] };
    return `${JSON.stringify(await (word === 'waits' ? older.waits(isWhole) : word === 'proposes' ? older.proposes(lines) : whoseIs(asked as string[])))}\n`;
  });
  return { taker: takerAt(path, clock), end };
});
test('a taker that answers what is no line, closes without a word, or stands still is away or knows nothing', async () => {
  const [strange, silent] = [await listening(async () => 'Not found\n'), await listening(async () => '')];
  assert.deepEqual([await takerAt(strange.path, clock).whoseIs(['scanner']), await takerAt(silent.path, clock).whoseIs(['scanner']), await takerAt(strange.path, clock).waits(true), await takerAt(strange.path, clock).proposes([])], [{}, 'away', 'away', 'away']);
  const [asked, late] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  // It answers in the end, so that whoever still waits hears that and does not wait for ever.
  const still = await listening(async () => {
    asked.resolve();
    await late.promise;
    return '{"area":"Halden"}\n';
  });
  const answer = takerAt(still.path, clock).whoseIs(['scanner']);
  await asked.promise;
  await pass(2_000, async () => {});
  late.resolve();
  assert.equal(await answer, 'away');
});

/** The home of somebody on kestrel, where T3 has one thread in the area Halden, with these messages. */
function homeWith(name: string, messages: [id: string, role: string, text: string][] = []) {
  const home = join(scratch, name);
  const [cards, own] = ['.config/areas', '.local/share/records-room'].map((name) => join(home, name)) as [string, string];
  mkdirSync(cards, { recursive: true });
  writeFileSync(join(cards, 'This computer.txt'), 'kestrel\n');
  writeFileSync(join(cards, 'Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'], recognise: { folders: ['~/work/returns'] } }));
  const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
  t3.project('returns', 'Returns', `${home}/work/returns`);
  t3.put('threads', { thread_id: 'one', project_id: 'returns', title: 'The pilot', created_at: AWAY, updated_at: AWAY, payload_json: '{}' });
  for (const [n, [id, role, text]] of messages.entries()) t3.put('messages', { message_id: id, thread_id: 'one', run_id: 'run-1', role, streaming: 0, created_at: `2026-12-15T07:5${n}:00.000Z`, updated_at: AWAY, payload_json: JSON.stringify({ id, role, text, createdBy: role === 'user' ? 'user' : 'agent', creationSource: role === 'user' ? 'web' : 'provider' }) });
  t3.close();
  return { home, own };
}

test('the shipped taker answers records of its own account alone, also after a kill that left its socket there', async () => {
  const { home, own } = homeWith('home');
  const taker = takerAt(join(own, 'taker.sock'), systemClock);
  assert.equal(await taker.whoseIs(['one']), 'away');
  for (let start = 0; start < 2; start++) {
    const program = startedTaker(home, 1, 20);
    running.push(program);
    // It trusts a card that stood for a minute.
    const { since } = await program.noted(undefined, ({ cards: seen }) => seen !== '');
    assert.deepEqual([await taker.whoseIs(['one']), await taker.whoseIs(['nobody'])], [{ area: 'Halden', away: since }, { away: since }]);
    assert.deepEqual([await taker.waits(true), await taker.waits(false), await taker.proposes([{ line: 1, group: 1, area: 'Halden' }])], [{ called: [], things: [] }, { called: [], things: [] }, { not: { line: 1, why: 'group', what: '1' } }]);
    assert.equal(statSync(own).mode & 0o077, 0);
    await program.kill();
    assert.equal(await taker.whoseIs(['one']), 'away');
  }
});

test('the shipped taker knows a repository on a card by the settings of Git in the folder, and leaves a client\'s folder in it to the client', async () => {
  const { home, own } = homeWith('repositories');
  const card = (name: string, more: object) => writeFileSync(join(home, '.config/areas', `${name}.json`), JSON.stringify({ area: 1, name, agents_on: ['this computer'], ...more }));
  card('Halden', { kind: 'own', recognise: { repositories: ['git.halden.example/lena/*'] } });
  card('Studio', { recognise: { folders: ['~/work/returns/easels'] } });
  mkdirSync(join(home, 'work/returns/.git'), { recursive: true });
  mkdirSync(join(home, 'work/returns/easels'));
  writeFileSync(join(home, 'work/returns/.git/config'), '[remote "origin"]\n\turl = git@git.halden.example:lena/returns.git\n');
  const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
  t3.project('easels', 'Easels', `${home}/work/returns/easels`);
  t3.put('threads', { thread_id: 'two', project_id: 'easels', title: 'The oak', created_at: AWAY, updated_at: AWAY, payload_json: '{}' });
  t3.close();
  const program = startedTaker(home, 1, 20);
  running.push(program);
  const { since } = await program.noted(undefined, ({ cards: seen }) => seen !== '');
  const taker = takerAt(join(own, 'taker.sock'), systemClock);
  assert.deepEqual([await taker.whoseIs(['one']), await taker.whoseIs(['two'])], [{ area: 'Halden', away: since }, { area: 'Studio', away: since }]);
  await program.kill();
});

test('all of it as it is shipped: what stands in T3 is found by an agent that asks in its thread, and opens by its key', async () => {
  const { home, own } = homeWith('whole', [['asks', 'user', 'When does the pilot start?'], ['answers', 'assistant', 'On Monday, with three scanners.']]);
  const archive = join(scratch, 'archive');
  mkdirSync(join(archive, '.config/areas'), { recursive: true });
  writeFileSync(join(archive, '.config/areas/This computer.txt'), 'harbor\n');
  writeFileSync(join(archive, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['kestrel'], read_by: ['kestrel'] }));
  const key = keyIn(own, systemChance);
  hasChosen(archive);
  const orders = ordersIn(archive);
  await orders.give('kestrel', publicHalf(key));
  orders.close();
  const store = await startedStore(archive);
  running.push(store);
  const certificate = certificateOf(readFileSync(join(archive, 'key.pem'), 'utf8'));
  writeFileSync(join(own, 'store.pem'), certificate);
  const program = startedTaker(home, store.port, 20);
  running.push(program);
  await program.noted(undefined, ({ heard, waits, cards }) => heard === 'heard' && waits === 0 && cards !== '');
  const line = tlsLine({ host: '127.0.0.1', port: store.port, key, store: certificate, clock: systemClock });
  const asks = async (question: object) => await ask({ clock: systemClock, taker: takerAt(join(own, 'taker.sock'), systemClock), store: line, on: 'harbor' }, { conversations: [{ source: 't3', place: 'one' }], zone: 'UTC', question }) as { looked: string; reason?: string; results?: { key: string }[]; lines: string[] };
  // The index is made a moment after something came in, and until then the answer says that it is not there, or that not all of it is.
  let found = await asks({ words: ['pilot start'] });
  for (; !found.results?.length || found.looked === 'part'; found = await asks({ words: ['pilot start'] })) assert.ok(found.reason === 'no-index' || found.looked !== 'nobody', found.lines[0]);
  const page = await asks({ read: found.results[0]!.key, whole: true });
  assert.match(found.lines.join('\n'), /^Looked through Halden up to .*When does the pilot start\?/s);
  assert.match(page.lines.join('\n'), /When does the pilot start\?.*On Monday, with three scanners\./s);
  assert.equal((await asks({ words: ['forklift'] })).lines.some((one) => one.startsWith('Nothing')), true);
  /** The shipped command, typed in this thread, or by an agent that names none. */
  const typed = (told: Record<string, string>, ...line: string[]) => new Promise<{ code: unknown; said: string }>((done) => {
    const { T3CODE_THREAD_ID: _, CLAUDE_CODE_SESSION_ID: __, ...env } = process.env;
    execFile(process.execPath, ['src/asker/programs/records.ts', home, '127.0.0.1', `${store.port}`, 'harbor', ...line], { env: { ...env, ...told } }, (error, said) => done({ code: error?.code ?? 0, said }));
  });
  const [here, page2, nowhere] = await Promise.all([typed({ T3CODE_THREAD_ID: 'one' }, 'find', 'pilot', 'start'), typed({ T3CODE_THREAD_ID: 'one' }, 'read', found.results[0]!.key), typed({ CLAUDECODE: '1' }, 'find', 'pilot')]);
  assert.deepEqual([here.code, here.said.includes('When does the pilot start?'), page2.code, page2.said.includes('On Monday')], [0, true, 0, true]);
  assert.deepEqual([nowhere.code, nowhere.said.startsWith('Nobody could look: it is not known which area')], [1, true]);
});
