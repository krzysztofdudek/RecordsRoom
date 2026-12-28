import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { newT3, t3Of, t3Program } from '../../../../sim/ports/taker/sources/source-t3.ts';
import { t3At } from '../../../../src/taker/sources/adapters/source-t3/sqlite.ts';
import type { NotRead, SourceT3, Stamp } from '../../../../src/taker/sources/ports/source-t3.ts';
import { openT3 } from '../../../driver/t3.ts';

const AT = '2026-12-15T08:30:00.000Z';
const LATER = '2026-12-15T08:31:00.000Z';
const read = <T>(got: T | NotRead) => {
  assert.notEqual(typeof got, 'string', String(got));
  return got as Exclude<T, NotRead>;
};
type Does = ReturnType<typeof t3Program>;
/** `at` sets the clock of the computer. `spoils`: T3 has ended, and the disk does not give back what this message of `one` says. */
type Side = { source: SourceT3; does: Does; at(time: string): void; spoils(message: string): void };
async function stampsOf(source: SourceT3, thread: string) {
  const all: Stamp[] = [];
  for (let next: string | undefined, first = true; first || next; first = false) {
    const page = read(await source.stamps(thread, next));
    assert.ok(page.rows.length <= 500);
    all.push(...page.rows);
    ({ next } = page);
  }
  return new Map(all.map((one) => [one.id, one]));
}
const begin = ({ does }: Side) => {
  does.project('returns', '/work/returns', 'Returns');
  does.project('studio', '/work/studio', 'Studio');
  does.thread('one', 'returns');
  does.thread('two', 'studio');
};

function contract(side: string, make: () => Side) {
  test(`${side} source-t3: each thread has its time, its project and the folder of that, also one whose project nobody knows, and one that was deleted`, async () => {
    const one = make();
    begin(one);
    one.does.thread('three', 'gone');
    one.at(LATER);
    one.does.deletes('two');
    const threads = read(await one.source.threads());
    assert.deepEqual(threads.toSorted((a, b) => a.id < b.id ? -1 : 1), [
      { id: 'one', time: AT, project: 'returns', folder: '/work/returns', title: 'Returns', gone: false },
      { id: 'three', time: AT, project: 'gone', folder: '', title: '', gone: false },
      { id: 'two', time: LATER, project: 'studio', folder: '/work/studio', title: 'Studio', gone: true },
    ]);
  });
  test(`${side} source-t3: every row of a thread is told once, page after page, by its table and its id, and no other thread's`, async () => {
    const one = make();
    begin(one);
    for (let n = 0; n < 1203; n++) one.does.says('one', `m${n}`, 'When does the pilot start?', { at: n % 3 ? AT : LATER });
    one.does.entry('one', 'm1', 'reasoning', { text: 'First the audit.' });
    one.does.turn('one', 'run-1', 'completed');
    one.does.session('one', 'session', 'native-1');
    one.does.says('two', 'other', 'And the shelves?');
    const stamps = await stampsOf(one.source, 'one');
    assert.deepEqual([...stamps.keys()].toSorted(), ['threads/one/returns', ...Array.from({ length: 1203 }, (_, n) => `messages/m${n}`), 'turn_items/m1', 'runs/run-1', 'provider_threads/session'].toSorted());
  });
  test(`${side} source-t3: the size of a row counts all of its columns, before it is read`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'After the audit. '.repeat(1000));
    const { size } = (await stampsOf(one.source, 'one')).get('messages/a')!;
    const { text } = read(await one.source.rows('one', 'returns', ['messages/a']))[0]!;
    assert.ok(size > 34_000 && size < text.length && text.length < size + 1000, `${size} of ${text.length}`);
  });
  test(`${side} source-t3: a row has another stamp when it was changed, also in the same moment and to an earlier time, and else the same`, async () => {
    const one = make();
    const { does, source } = one;
    begin(one);
    const changes: [string, () => void][] = [
      ['messages/a', () => does.says('one', 'a', 'When?')],
      ['messages/a', () => does.says('one', 'a', 'When does it start?')],
      ['messages/a', () => { one.at('2026-12-15T07:30:00.000Z'); does.says('one', 'a', 'When does it start?', { at: '2026-12-15T07:30:00.000Z' }); }],
      ['turn_items/b', () => does.entry('one', 'b', 'command_execution', { status: 'running', input: 'ls' })],
      ['turn_items/b', () => does.entry('one', 'b', 'command_execution', { status: 'completed', input: 'ls' })],
      ['runs/c', () => does.turn('one', 'c', 'running')],
      ['runs/c', () => does.turn('one', 'c', 'completed')],
      ['runs/c', () => does.turn('one', 'c', 'rolled_back')],
      ['threads/one/returns', () => does.thread('one', 'returns', 'The pilot')],
      ['provider_threads/d', () => does.session('one', 'd', 'native-1')],
      ['provider_threads/d', () => does.session('one', 'd', 'native-2')],
    ];
    for (const [id, change] of changes) {
      const before = await stampsOf(source, 'one');
      change();
      const then = await stampsOf(source, 'one');
      const others = [...then].filter(([key, { stamp }]) => before.get(key)?.stamp !== stamp).map(([key]) => key);
      assert.deepEqual(others, [id]);
    }
  });
  test(`${side} source-t3: a message and an entry have another stamp and say so while their turn is taken back, and no other row does`, async () => {
    const one = make();
    const { does, source } = one;
    begin(one);
    for (const run of ['run-1', 'run-2']) does.turn('one', run, 'completed');
    does.says('one', 'a', 'When?');
    does.entry('one', 'b', 'command_execution', { input: 'ls' });
    does.says('one', 'other', 'And then?', { run: 'run-2' });
    does.says('one', 'alone', 'And the shelves?', { run: null });
    const look = async () => {
      const stamps = await stampsOf(source, 'one');
      const rows = read(await source.rows('one', 'returns', [...stamps.keys()]));
      for (const { id, stamp } of rows) assert.equal(stamp, stamps.get(id)!.stamp);
      return { stamps, back: rows.filter(({ text }) => (JSON.parse(text) as { back?: boolean }).back).map(({ id }) => id).toSorted() };
    };
    const before = await look();
    assert.deepEqual(before.back, []);
    does.turn('one', 'run-1', 'rolled_back');
    const then = await look();
    assert.deepEqual(then.back, ['messages/a', 'turn_items/b']);
    assert.deepEqual([...then.stamps].filter(([id, { stamp }]) => before.stamps.get(id)?.stamp !== stamp).map(([id]) => id).toSorted(), ['messages/a', 'runs/run-1', 'turn_items/b']);
    does.turn('one', 'run-1', 'completed');
    assert.deepEqual(await look(), before);
  });
  test(`${side} source-t3: a word gives its thread another time, and changes neither its row nor that of the session`, async () => {
    const one = make();
    begin(one);
    one.does.session('one', 'session', 'native-1');
    const before = await stampsOf(one.source, 'one');
    one.at(LATER);
    one.does.says('one', 'a', 'When?');
    one.does.session('one', 'session', 'native-1');
    const then = await stampsOf(one.source, 'one');
    assert.equal(read(await one.source.threads()).find(({ id }) => id === 'one')!.time, LATER);
    for (const [id, { stamp }] of before) assert.equal(then.get(id)!.stamp, stamp);
  });
  test(`${side} source-t3: a row that T3 has not finished is told so`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'The pil', { role: 'assistant', streaming: true });
    one.does.says('one', 'b', 'When?');
    for (const status of ['pending', 'running', 'waiting', 'completed', 'failed', 'cancelled', 'interrupted']) one.does.entry('one', status, 'command_execution', { status });
    one.does.turn('one', 'open', 'running');
    one.does.turn('one', 'done', 'completed');
    one.does.turn('one', 'back', 'rolled_back');
    const open = [...(await stampsOf(one.source, 'one')).values()].filter(({ writing }) => writing).map(({ id }) => id);
    assert.deepEqual(open.toSorted(), ['messages/a', 'runs/open', 'turn_items/pending', 'turn_items/running', 'turn_items/waiting']);
  });
  test(`${side} source-t3: an unfinished row says since when it stands as it is`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'The pil', { role: 'assistant', streaming: true });
    one.does.entry('one', 'b', 'command_execution', { status: 'running' });
    one.does.turn('one', 'c', 'running');
    one.at(LATER);
    one.does.says('one', 'a', 'The pilot', { role: 'assistant', streaming: true });
    const since = async () => [...(await stampsOf(one.source, 'one')).values()].flatMap(({ id, writing }) => writing ? [[id, writing]] : []).toSorted();
    assert.deepEqual(await since(), [['messages/a', LATER], ['runs/c', AT], ['turn_items/b', AT]]);
    assert.deepEqual(read(await one.source.rows('one', 'returns', ['messages/a', 'turn_items/b'])).map(({ writing }) => writing).toSorted(), [AT, LATER]);
  });
  test(`${side} source-t3: a box has another stamp and says who answered it as soon as a message says that`, async () => {
    const one = make();
    const { does, source } = one;
    begin(one);
    for (const n of [1, 2, 3]) does.entry('one', `box-${n}`, 'user_input_request', { requestId: `ask-${n}`, questions: [] });
    does.entry('one', 'call', 'command_execution', { requestId: 'ask-2' });
    const look = async () => {
      const stamps = await stampsOf(source, 'one');
      const rows = read(await source.rows('one', 'returns', [...stamps.keys()]));
      for (const { id, stamp } of rows) assert.equal(stamp, stamps.get(id)!.stamp);
      return { stamps, answered: rows.flatMap(({ id, text }) => { const { answered } = JSON.parse(text) as { answered?: unknown }; return answered ? [[id, answered]] : []; }) };
    };
    const before = await look();
    does.says('one', 'async-answer:ask-1', 'The second.');
    does.says('one', 'async-answer:ask-2', 'The third.', { createdBy: 'agent', creationSource: 'mcp' });
    const then = await look();
    assert.deepEqual([before.answered, then.answered], [[], [['turn_items/box-1', { createdBy: 'user', creationSource: 'web' }], ['turn_items/box-2', { createdBy: 'agent', creationSource: 'mcp' }]]]);
    assert.deepEqual([...before.stamps].filter(([id, { stamp }]) => then.stamps.get(id)?.stamp !== stamp).map(([id]) => id), ['turn_items/box-1', 'turn_items/box-2']);
  });
  test(`${side} source-t3: rows that the disk does not give back are unreadable, and those of another thread are read`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'kestrel '.repeat(5000));
    one.does.says('two', 'b', 'And the shelves?');
    one.spoils('kestrel ');
    assert.equal(read(await one.source.threads()).length, 2);
    assert.equal(await one.source.rows('one', 'returns', ['messages/a']), 'unreadable');
    assert.equal(read(await one.source.rows('two', 'studio', ['messages/b'])).length, 1);
  });
  test(`${side} source-t3: a row comes as it stands with all its columns, and one that is gone by now is left out`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'When does the pilot start?');
    const rows = read(await one.source.rows('one', 'returns', ['messages/a', 'messages/gone', 'threads/one/returns']));
    const [message, thread] = [rows.find(({ id }) => id === 'messages/a')!, rows.find(({ id }) => id.startsWith('threads/'))!];
    const { id, row } = JSON.parse(message.text) as { id: string; row: Record<string, unknown> };
    assert.deepEqual([rows.length, id, row.run_id, row.created_at, (JSON.parse(String(row.payload_json)) as { text: string }).text], [2, 'messages/a', 'run-1', AT, 'When does the pilot start?']);
    assert.equal(thread.stamp, (await stampsOf(one.source, 'one')).get('threads/one/returns')!.stamp);
  });
  test(`${side} source-t3: a thread that was moved tells where it began and each change in its order, what the clock said before and after it, and the folders of all projects, also of a deleted one`, async () => {
    const one = make();
    const { does, source } = one;
    begin(one);
    does.repairs('one');
    assert.deepEqual(await source.changes('one', 'returns'), { at: [] });
    one.at(LATER);
    does.turn('one', 'run-1', 'running');
    does.moves('one', 'studio');
    assert.deepEqual(await source.changes('one', 'returns'), { at: [] });
    does.turn('one', 'run-1', 'completed');
    does.moves('one', 'studio');
    one.at('2026-12-15T07:30:00.000Z');
    does.moves('one', 'returns', 'thread.project.adopt-folder');
    one.at('2026-12-15T07:31:00.000Z');
    does.says('one', 'a', 'When?');
    does.project('mill', '/work/mill', 'Mill');
    does.drops('mill');
    const { at, first, folders } = read(await source.changes('one', 'returns'));
    assert.deepEqual([at.map((one) => ({ ...one })), first, folders!.toSorted()], [
      [{ earliest: '2026-12-15T07:30:00.000Z', latest: LATER }, { earliest: '2026-12-15T07:30:00.000Z', latest: LATER }],
      { project: 'returns', folder: '/work/returns', title: 'Returns' }, ['/work/mill', '/work/returns', '/work/studio'],
    ]);
    assert.equal(await source.changes('one', 'studio'), 'busy');
    assert.deepEqual(await source.changes('two', 'studio'), { at: [] });
  });
  test(`${side} source-t3: a row was said when its turn was asked for, and one without a turn when it says so itself, but a question box never says so`, async () => {
    const one = make();
    const { does, source } = one;
    begin(one);
    does.turn('one', 'run-1', 'completed');
    one.at(LATER);
    does.says('one', 'a', 'When?');
    does.says('one', 'b', 'And then?', { run: null });
    does.entry('one', 'c', 'command_execution', { input: 'ls', startedAt: LATER });
    does.entry('one', 'd', 'command_execution', { run: null, input: 'ls', startedAt: LATER });
    does.entry('one', 'e', 'command_execution', { run: null, input: 'ls', startedAt: null });
    does.session('one', 'f', 'native-1');
    does.box('one', 'g');
    does.box('one', 'h', { run: null });
    does.helper('one', 'i');
    does.helper('one', 'j', { run: null });
    const said = [...(await stampsOf(source, 'one')).values()].map((row) => [row.id, row.said]).toSorted();
    assert.deepEqual(said, [['messages/a', AT], ['messages/b', LATER], ['provider_threads/f', undefined], ['runs/run-1', AT], ['runtime_requests/g', AT], ['runtime_requests/h', undefined], ['subagents/i', AT], ['subagents/j', LATER], ['threads/one/returns', undefined], ['turn_items/c', AT], ['turn_items/d', LATER], ['turn_items/e', undefined]]);
  });
  test(`${side} source-t3: rows of a thread that is in another project by now are not given`, async () => {
    const one = make();
    begin(one);
    one.does.says('one', 'a', 'When?');
    one.does.moves('one', 'studio');
    assert.equal(await one.source.rows('one', 'returns', ['messages/a']), 'busy');
    assert.equal(read(await one.source.rows('one', 'studio', ['messages/a'])).length, 1);
  });
  test(`${side} source-t3: it names the conversations that the agents' programs keep, whichever program it is`, async () => {
    const one = make();
    begin(one);
    one.does.session('one', 'a', 'native-1');
    one.does.session('two', 'b', 'native-2', 'codex');
    assert.deepEqual(read(await one.source.conversations()), new Set(['native-1', 'native-2']));
  });
}
contract('simulated', () => {
  let time = AT;
  const t3 = newT3();
  return { source: t3Of(t3), does: t3Program(t3, () => time), at: (to) => { time = to; }, spoils: () => t3.spoiled.add('one') };
});

const scratch = mkdtempSync(join(tmpdir(), 'source-t3-'));
const open = new Set<{ close(): void }>();
after(() => {
  for (const one of open) one.close();
  rmSync(scratch, { recursive: true, force: true });
});
/** An invented T3 with a file of its own, and what its program does. The file has all of it as soon as somebody reads. */
function real() {
  const path = join(mkdtempSync(join(scratch, 't3-')), 'statev2.sqlite');
  let time = AT;
  const t3 = newT3();
  const file = openT3(path);
  open.add(file);
  const program = t3Program(t3, () => time);
  const does = Object.fromEntries(Object.entries(program).map(([name, act]) => [name, (...given: unknown[]) => {
    (act as (...all: unknown[]) => void)(...given);
    stale = true;
  }])) as Does;
  let stale = false;
  const settled = () => {
    if (stale) file.has(t3);
    stale = false;
  };
  const from = t3At(path);
  const source: SourceT3 = {
    threads: () => { settled(); return from.threads(); },
    conversations: () => { settled(); return from.conversations(); },
    changes: (...given) => { settled(); return from.changes(...given); },
    stamps: (...given) => { settled(); return from.stamps(...given); },
    rows: (...given) => { settled(); return from.rows(...given); },
  };
  const closes = () => { settled(); open.delete(file); file.close(); };
  /** What is too long for its page goes on in others, each of which begins with the number of the next. */
  const spoils = (words: string) => {
    closes();
    const bytes = readFileSync(path);
    const page = bytes.readUInt16BE(16);
    const inside = bytes.indexOf(words.repeat(page / words.length - 2));
    assert.ok(inside > page);
    bytes.writeUInt32BE(0xffffffff, inside - inside % page);
    writeFileSync(path, bytes);
  };
  return { source, does, at: (to: string) => { time = to; }, path, file, closes, spoils };
}
contract('real', real);

const all = async (source: SourceT3) => [await source.threads(), await source.conversations(), await source.changes('one', 'returns'), await source.stamps('one'), await source.rows('one', 'returns', ['messages/a'])];
test('real source-t3: without a database T3 is missing, and none is made', async () => {
  const path = join(scratch, 'nothing', 'statev2.sqlite');
  assert.deepEqual([...await all(t3At(path)), existsSync(path)], [...Array(5).fill('missing'), false]);
});
test('real source-t3: beside the database of a T3 that is closed no file is laid, and it is not changed', async () => {
  const one = real();
  begin(one);
  one.does.says('one', 'a', 'When?');
  one.closes();
  const folder = join(one.path, '..');
  assert.deepEqual(readdirSync(folder), ['statev2.sqlite']);
  const seen = await all(t3At(one.path));
  assert.ok(seen.every((got) => typeof got !== 'string'));
  assert.deepEqual(readdirSync(folder), ['statev2.sqlite']);
});
test('real source-t3: when T3 starts in the middle of a step, nothing that was read in it counts', async (t) => {
  const one = real();
  begin(one);
  one.does.says('one', 'a', 'When?');
  one.closes();
  const source = t3At(one.path);
  const steps = [() => source.threads(), () => source.conversations(), () => source.changes('one', 'returns'), () => source.stamps('one'), () => source.rows('one', 'returns', ['messages/a'])];
  const { exec } = DatabaseSync.prototype;
  for (const step of steps) {
    let started: ReturnType<typeof openT3> | undefined;
    const mocked = t.mock.method(DatabaseSync.prototype, 'exec', function (this: DatabaseSync, sql: string) {
      exec.call(this, sql);
      if (sql !== 'begin' || started) return;
      mocked.mock.restore();
      started = openT3(one.path);
      started.project('mill', 'Mill', '/work/mill');
    });
    const got = await step();
    started!.close();
    assert.equal(got, 'busy');
    assert.notEqual(await step(), 'busy');
  }
});
test('real source-t3: rows that stand only in the journal of a T3 that crashed are read', async () => {
  const one = real();
  begin(one);
  one.file.file.exec('pragma wal_autocheckpoint = 0');
  one.does.says('one', 'a', 'When?');
  await one.source.threads();
  for (const ends of [['', '-wal', '-shm'], ['', '-wal']]) {
    const folder = mkdtempSync(join(scratch, 'crashed-'));
    for (const end of ends) cpSync(`${one.path}${end}`, join(folder, `statev2.sqlite${end}`));
    const got = await t3At(join(folder, 'statev2.sqlite')).rows('one', 'returns', ['messages/a']);
    assert.equal(read(got).length, 1, ends.join());
  }
});
test('real source-t3: a database that somebody holds is busy, and read as soon as it is let go', async () => {
  const one = real();
  begin(one);
  one.does.says('one', 'a', 'When?');
  await one.source.threads();
  one.file.file.exec('pragma locking_mode = exclusive; begin exclusive');
  const held = await one.source.threads();
  one.file.file.exec('commit; pragma locking_mode = normal; select 1 from projection_projects');
  assert.deepEqual([held, typeof await one.source.threads()], ['busy', 'object']);
});
test('real source-t3: while T3 writes, it is read as it was before, and T3 waits for nobody', async () => {
  const one = real();
  begin(one);
  await one.source.threads();
  one.file.file.exec("begin immediate; update orchestration_v2_projection_threads set title = 'Another'");
  const got = read(await one.source.threads());
  one.file.file.exec('commit');
  assert.equal(got.length, 2);
});
test('real source-t3: a table or a column that is read is gone or of another type, and nothing is read; anything else may change', async () => {
  const prefix = 'orchestration_v2_projection_';
  const changes: [string, 'changed' | 'object'][] = [
    ['create table projection_new (id text)', 'object'],
    ['drop table projection_unread', 'object'],
    [`alter table ${prefix}messages add column mood text`, 'object'],
    [`alter table ${prefix}messages drop column cjk_bigrams`, 'object'],
    [`alter table ${prefix}messages rename column streaming to flows`, 'changed'],
    [`alter table ${prefix}turn_items rename to ${prefix}entries`, 'changed'],
    [`alter table ${prefix}runs drop column completed_at`, 'changed'],
    [`alter table ${prefix}threads drop column updated_at; alter table ${prefix}threads add column updated_at integer`, 'changed'],
    ['alter table projection_projects drop column workspace_root', 'changed'],
    [`alter table ${prefix}nodes drop column run_id`, 'changed'],
    ['drop table orchestration_events', 'changed'],
    ['alter table orchestration_command_receipts drop column result_sequence', 'changed'],
  ];
  for (const [change, says] of changes) {
    const one = real();
    begin(one);
    one.does.says('one', 'a', 'When?');
    await one.source.threads();
    one.file.file.exec(change);
    for (const got of await all(t3At(one.path))) assert.equal(typeof got === 'string' ? got : 'object', says, change);
  }
});
test('real source-t3: a file that is no database, or a damaged one, cannot be read, and nothing is taken from it', async () => {
  const path = join(mkdtempSync(join(scratch, 'broken-')), 'statev2.sqlite');
  writeFileSync(path, 'no database. '.repeat(1000));
  assert.deepEqual(await all(t3At(path)), Array(5).fill('unreadable'));
});
