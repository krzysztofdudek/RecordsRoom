import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { constants, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import promises from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after, type TestContext } from 'node:test';
import { ATTACHED, filesOf, RESULTS, type Lying } from '../../../../sim/ports/taker/sources/files-of-t3.ts';
import { newT3, t3Of, t3Program } from '../../../../sim/ports/taker/sources/source-t3.ts';
import type { T3File } from '../../../../src/both/conversations/offers.ts';
import { filesBeside } from '../../../../src/taker/sources/adapters/source-t3/files.ts';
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
  test(`${side} source-t3: a box with files given in it has another stamp than an earlier release noted for it, and one without files has not`, async () => {
    const one = make();
    begin(one);
    for (const [id, beside] of [['none', undefined], ['empty', {}], ['given', { which: [{ type: 'image', id: 'x' }] }]] as const) one.does.entry('one', id, 'user_input_request', { requestId: id, questions: [], questionAnswer: { answers: {}, ...beside === undefined ? {} : { attachmentsByQuestionId: beside } } });
    one.does.entry('one', 'tool', 'dynamic_tool', { input: {}, questionAnswer: { attachmentsByQuestionId: { which: [1] } } });
    assert.deepEqual([...await stampsOf(one.source, 'one')].filter(([, { stamp }]) => stamp.endsWith(' files')).map(([id]) => id), ['turn_items/given']);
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
  test(`${side} source-t3: a thread in a worktree has the folder of its project, for the worktree is often gone`, async () => {
    const { does, source } = make();
    does.project('plans', '/work/plans', 'Plans');
    does.thread('one', 'plans', 'The ramps', { worktreePath: '/copies/ramps', branch: 'ramps' });
    assert.deepEqual(read(await source.threads()).map(({ id, folder }) => [id, folder]), [['one', '/work/plans']]);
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
    assert.deepEqual([read(await one.source.conversations('two')), read(await one.source.conversations('three'))], [new Set(['native-2']), new Set()]);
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
  const from = t3At(path, scratch);
  const source: SourceT3 = {
    ...from,
    threads: () => { settled(); return from.threads(); },
    conversations: (...given) => { settled(); return from.conversations(...given); },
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
  assert.deepEqual([...await all(t3At(path, scratch)), existsSync(path)], [...Array(5).fill('missing'), false]);
});
test('real source-t3: beside the database of a T3 that is closed no file is laid, and it is not changed', async () => {
  const one = real();
  begin(one);
  one.does.says('one', 'a', 'When?');
  one.closes();
  const folder = join(one.path, '..');
  assert.deepEqual(readdirSync(folder), ['statev2.sqlite']);
  const seen = await all(t3At(one.path, scratch));
  assert.ok(seen.every((got) => typeof got !== 'string'));
  assert.deepEqual(readdirSync(folder), ['statev2.sqlite']);
});
test('real source-t3: when T3 starts in the middle of a step, nothing that was read in it counts', async (t) => {
  const one = real();
  begin(one);
  one.does.says('one', 'a', 'When?');
  one.closes();
  const source = t3At(one.path, scratch);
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
    const got = await t3At(join(folder, 'statev2.sqlite'), scratch).rows('one', 'returns', ['messages/a']);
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
    for (const got of await all(t3At(one.path, scratch))) assert.equal(typeof got === 'string' ? got : 'object', says, change);
  }
});
test('real source-t3: a file that is no database, or a damaged one, cannot be read, and nothing is taken from it', async () => {
  const path = join(mkdtempSync(join(scratch, 'broken-')), 'statev2.sqlite');
  writeFileSync(path, 'no database. '.repeat(1000));
  assert.deepEqual(await all(t3At(path, scratch)), Array(5).fill('unreadable'));
});

/** Nobody can set back when a real name was last changed, so what a row names here was looked at long after that. A file gets no time after 2037, for some disks keep an earlier one in its place. */
const [SOON, FAR] = ['2037-01-01T00:00:00.000Z', '2999-01-01T00:00:00.000Z'];
const LONG_AGO = '2001-01-01T00:00:00.000Z';
type Beside = Pick<SourceT3, 'file' | 'deletes'>;
/** `on` gives the path at which this stands now, below the person's home or in one of the folders of the two programs. */
type OnDisk = { source: Beside; on(way: string, stood: Partial<Lying>): string; settings(text: string): void };
const WORDS = Buffer.from('The scanners land on 18 January.');
const said = (got: Awaited<ReturnType<Beside['file']>>) => typeof got === 'string' ? got : Buffer.from(got.bytes).toString();
const picture = (path: string, more: Partial<T3File> = {}): T3File => ({ of: 'viewedImagePath', is: 'picture', path, at: FAR, ...more });
const result = (path: string, sessions = ['native-1']): T3File => ({ of: 'savedOutputPath', is: 'result', path, at: FAR, sessions });
/** What was attached to the thread `one`, as T3 calls it. */
const MINE = 'one-a7000000-0000-4000-8000-0000000000a1';
const attached = (path: string, more: Partial<T3File> = {}): T3File => ({ of: path, is: 'attached', path, at: FAR, thread: 'one', size: WORDS.length, ...more });

function named(side: string, make: () => OnDisk) {
  test(`${side} source-t3: a file that a row names is read in pieces, with its size and where it lies, and nothing behind its end`, async () => {
    const { source, on } = make();
    const path = on('pictures/plan.png', { bytes: WORDS });
    const got = await source.file(picture(path), 4, 8);
    assert.ok(typeof got !== 'string');
    assert.deepEqual([said(got), got.size, got.path], ['scanners', WORDS.length, path]);
    assert.deepEqual([said(await source.file(picture(path), WORDS.length, 8)), said(await source.file(picture(path), 0, 0)), said(await source.file(picture(path), 0, 999))], ['', '', WORDS.toString()]);
  });
  test(`${side} source-t3: a file that was changed or renamed after its row is gone, and so is one that nobody finds, or whose row has no time`, async () => {
    const { source, on } = make();
    const path = on('pictures/plan.png', { bytes: WORDS, changed: SOON });
    assert.equal(said(await source.file(picture(path), 0, 99)), WORDS.toString());
    for (const at of ['2036-01-01T00:00:00.000Z', LONG_AGO, '', 'on Tuesday']) assert.equal(await source.file(picture(path, { at }), 0, 99), 'gone', at);
    // Its own time was set back, and the disk knows better.
    const back = on('pictures/back.png', { bytes: WORDS });
    assert.deepEqual([await source.file(picture(back, { at: '2011-01-01T00:00:00.000Z' }), 0, 99), await source.file(picture(`${path}.old`), 0, 99)], ['gone', 'gone']);
  });
  const ODD: [string, Partial<Lying>][] = [['a folder', { is: 'folder' }], ['a pipe or a device', { is: 'pipe' }], ['a file with a second name', { bytes: WORDS, names: 2 }], ['a file of another person', { bytes: WORDS, isOthers: true }]];
  for (const [what, stood] of ODD) {
    test(`${side} source-t3: ${what} is not what a row names`, async () => {
      const { source, on } = make();
      assert.equal(await source.file(picture(on('pictures/odd.png', stood)), 0, 99), 'elsewhere');
    });
  }
  test(`${side} source-t3: no link is followed at the end of a path, and one on the way says where the file really lies`, async () => {
    const { source, on } = make();
    const path = on('private/plan.png', { bytes: WORDS });
    const link = on('pictures/link.png', { to: path });
    const folder = on('shown', { to: path.slice(0, path.lastIndexOf('/')) });
    const got = await source.file(picture(`${folder}/plan.png`), 0, 99);
    assert.deepEqual([await source.file(picture(link), 0, 99), typeof got === 'string' ? got : got.path], ['elsewhere', path]);
  });
  test(`${side} source-t3: a path that goes back up, is not from the root on, or names nothing is not followed`, async () => {
    const { source, on } = make();
    const path = on('pictures/plan.png', { bytes: WORDS });
    const folder = path.slice(0, path.lastIndexOf('/'));
    for (const one of [`${folder}/../pictures/plan.png`, `${folder}/./plan.png`, `${folder}//plan.png`, 'pictures/plan.png', '', `${path}\0`, `~/pictures/plan.png`]) assert.equal(await source.file(picture(one), 0, 99), 'elsewhere', one);
  });
  test(`${side} source-t3: the rest of a result lies only where Claude Code puts it, also when a link says so`, async () => {
    const { source, on } = make();
    const good = on('results/returns/native-1/tool-results/rest.txt', { bytes: WORDS });
    assert.equal(said(await source.file(result(good, ['native-0', 'native-1']), 0, 99)), WORDS.toString());
    // Another thread's, and one of which nobody knows a conversation.
    for (const sessions of [['native-2'], ['returns/native-1'], ['rest.txt'], ['tool-results'], []]) assert.equal(await source.file(result(good, sessions), 0, 99), 'elsewhere', sessions[0]);
    const other = on('private/native-1/tool-results/rest.txt', { bytes: WORDS });
    const link = on('results/returns/linked', { to: other.slice(0, other.indexOf('/native-1')) });
    const words = on('results/returns/native-1/one.jsonl', { bytes: WORDS });
    for (const one of [other, `${link}/native-1/tool-results/rest.txt`, words]) assert.equal(await source.file(result(one), 0, 99), 'elsewhere', one);
  });
  test(`${side} source-t3: what was attached is found by its id, in its own thread and with its own size`, async () => {
    const { source, on } = make();
    on(`attached/${MINE}.png`, { bytes: WORDS });
    // Half of it, and its text, which T3 lays beside it.
    on(`attached/${MINE}.part`, { bytes: WORDS });
    on(`attached/${MINE}.png.txt`, { bytes: WORDS });
    assert.equal(said(await source.file(attached(MINE), 0, 99)), WORDS.toString());
    assert.deepEqual([await source.file(attached(MINE, { size: 3 }), 0, 99), await source.file(attached(`${MINE.slice(0, -1)}2`), 0, 99)], ['gone', 'gone']);
    // The one of `one-two` begins as those of `one` do.
    for (const id of [MINE.replace('one', 'two'), MINE.replace('one', 'one-two'), `${MINE}-`, `${MINE}-mp4-mp4`, 'one-a1', '../settings', 'one-/../../settings', '']) {
      if (/^[\w-]+$/.test(id)) on(`attached/${id}.png`, { bytes: WORDS });
      assert.equal(await source.file(attached(id), 0, 99), 'elsewhere', id);
    }
  });
  test(`${side} source-t3: what was attached is found in a thread whose id T3 writes in another way there, and with an ending behind the id`, async () => {
    const { source, on } = make();
    const uuid = MINE.slice(4);
    for (const [thread, form] of [['mcp:one', 'mcp-one'], ['thread:Task%3Aone:', 'thread-task-3aone'], [`${'x'.repeat(79)}:one`, 'x'.repeat(79)], ['x'.repeat(90), 'x'.repeat(80)]]) {
      for (const id of [`${form}-${uuid}`, `${form}-${uuid}-mp4`]) {
        on(`attached/${id}.mp4`, { bytes: WORDS });
        assert.equal(said(await source.file(attached(id, { thread: thread! }), 0, 99)), WORDS.toString(), id);
      }
    }
  });
  test(`${side} source-t3: each piece says by its stamp which file it is of`, async () => {
    const { source, on } = make();
    const [path, other] = [on('pictures/plan.png', { bytes: WORDS }), on('pictures/other.png', { bytes: WORDS })];
    const stampOf = async (one: string, from = 0) => {
      const got = await source.file(picture(one), from, 8);
      return typeof got === 'string' ? got : got.stamp;
    };
    const first = await stampOf(path);
    assert.equal(await stampOf(path, 8), first);
    assert.notEqual(await stampOf(other, 8), first);
  });
  test(`${side} source-t3: an attachment that is a link to elsewhere is not read`, async () => {
    const { source, on } = make();
    on(`attached/${MINE}.png`, { to: on('private/plan.png', { bytes: WORDS }) });
    assert.equal(await source.file(attached(MINE), 0, 99), 'elsewhere');
  });
  test(`${side} source-t3: it deletes old commands only when its settings say so`, async () => {
    const { source, settings } = make();
    const heard = [];
    for (const text of ['{}', '{"deleteOldToolCalls":true}', '{"deleteOldToolCalls":false}', '{"deleteOldToolCalls":"no"}']) {
      settings(text);
      heard.push(await source.deletes());
    }
    assert.deepEqual(heard, [false, true, false, false]);
  });
}

named('simulated', () => {
  const beside = { at: new Map<string, Lying>(), settings: '{}' };
  return {
    source: { file: (...given) => filesOf(beside).file(...given), deletes: () => filesOf(beside).deletes() },
    on: (way, stood) => {
      const path = way.startsWith('results/') ? RESULTS + way.slice(7) : way.startsWith('attached/') ? ATTACHED + way.slice(8) : `/home/alice/${way}`;
      beside.at.set(path, { changed: AT, ...stood });
      return path;
    },
    settings: (text) => { beside.settings = text; },
  };
});

const onDisk = (): OnDisk & { folder: string; results: string } => {
  const home = realpathSync(mkdtempSync(join(scratch, 'home-')));
  const folder = join(home, '.t3/userdata');
  const results = join(home, '.claude/projects');
  for (const one of [join(folder, 'attachments'), results]) mkdirSync(one, { recursive: true });
  return {
    folder,
    results,
    source: filesBeside(folder, results),
    on: (way, { bytes, changed, to, is, isOthers, names }) => {
      if (is === 'pipe') return '/dev/null';
      if (isOthers) return '/etc/passwd';
      const path = way.startsWith('results/') ? results + way.slice(7) : way.startsWith('attached/') ? join(folder, 'attachments') + way.slice(8) : join(home, way);
      mkdirSync(is ? path : dirname(path), { recursive: true });
      if (to !== undefined) symlinkSync(to, path);
      else if (!is) writeFileSync(path, bytes!);
      if (names) linkSync(path, `${path}.second`);
      if (!is && to === undefined) utimesSync(path, 0, Date.parse(changed ?? LONG_AGO) / 1000);
      return path;
    },
    settings: (text) => writeFileSync(join(folder, 'settings.json'), text),
  };
};
named('real', onDisk);

test('real source-t3: without its settings and its folder T3 deletes nothing, and nothing was attached', async () => {
  const source = filesBeside(join(scratch, 'nothing'), join(scratch, 'none'));
  assert.deepEqual([await source.deletes(), await source.file(attached(MINE), 0, 99), await source.file(result(join(scratch, 'none/native-1/tool-results/b')), 0, 99)], [false, 'gone', 'gone']);
});

/** What happens on the disk right before the taker takes one of its steps there. */
function before(t: TestContext, steps: Partial<Record<'lstat' | 'realpath' | 'open', (path: string, how: unknown) => void>>) {
  for (const [name, happens] of Object.entries(steps) as [keyof typeof steps, (path: string, how: unknown) => void][]) {
    const does = promises[name] as (...given: unknown[]) => unknown;
    t.mock.method(promises, name, (path: string, ...more: unknown[]) => {
      happens(path, more[0]);
      return does(path, ...more);
    });
  }
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
}

test('real source-t3: a folder that is a link when the file is looked at and opened, and not when it is asked where that lies, does not pass for another', async (t) => {
  const { source, on } = onDisk();
  const path = on('shown/plan.png', { bytes: WORDS });
  const hidden = dirname(on('private/plan.png', { bytes: Buffer.from('The harbour code is 4711.') }));
  const shown = dirname(path);
  const links = () => {
    renameSync(shown, `${shown} aside`);
    symlinkSync(hidden, shown);
  };
  before(t, { lstat: links, realpath: (one) => {
    if (one !== path) return;
    unlinkSync(shown);
    renameSync(`${shown} aside`, shown);
  }, open: links });
  assert.equal(await source.file(picture(path), 0, 99), 'gone');
});

test('real source-t3: a pipe that stands in the place of a file by the time it is opened holds nobody up and is not read', async (t) => {
  const { source, on } = onDisk();
  const path = on('pictures/plan.png', { bytes: WORDS });
  before(t, { open: (_, how) => {
    if (!(Number(how) & constants.O_NONBLOCK)) throw new Error('Opened like this, a pipe waits for somebody who writes.');
    unlinkSync(path);
    execFileSync('mkfifo', [path]);
  } });
  assert.equal(await source.file(picture(path), 0, 99), 'elsewhere');
});

test('real source-t3: on a Mac nothing is opened where macOS would first ask the person, also when a link leads there, and beside those folders all is read', async (t) => {
  const { folder, results, on } = onDisk();
  const source = filesBeside(folder, results, true);
  const asked: string[] = [];
  const path = on('pictures/plan.png', { bytes: WORDS });
  const link = on('linked/plan.png', { bytes: WORDS });
  const looks = (one: string) => { asked.push(one); };
  before(t, { lstat: looks, realpath: looks, open: looks });
  for (const one of ['/Users/alice/Desktop/plan.png', '/Users/alice/Documents/returns/plan.png', '/Users/alice/documents/plan.png', '/Users/alice/Downloads/plan.png', '/Users/alice/Library/Mobile Documents/plan.png', '/Volumes/Blue/plan.png', '/System/Volumes/Data/Users/alice/Desktop/plan.png']) {
    assert.equal(await source.file(picture(one), 0, 99), 'elsewhere', one);
    assert.ok(!asked.includes(one), one);
  }
  const { realpath } = promises;
  t.mock.method(promises, 'realpath', async (one: string) => one === link ? '/Users/alice/Documents/plan.png' : realpath(one));
  syncBuiltinESMExports();
  assert.equal(await source.file(picture(link), 0, 99), 'elsewhere');
  assert.ok(!asked.includes('/Users/alice/Documents/plan.png'));
  assert.equal(said(await source.file(picture(path), 0, 99)), WORDS.toString());
  assert.equal(await source.file(picture('/Users/alice/returns/Documents/plan.png'), 0, 99), 'gone');
  assert.equal(await filesBeside(folder, results, false).file(picture('/Volumes/Blue/plan.png'), 0, 99), 'gone');
});
