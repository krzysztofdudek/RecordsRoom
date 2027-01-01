import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chmodSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { newDisk, waitingOn } from '../../../../sim/ports/taker/bringing/waiting.ts';
import { waitingIn } from '../../../../src/taker/bringing/adapters/waiting/sqlite.ts';
import type { Copy } from '../../../../src/taker/bringing/domain/copy.ts';
import type { Waiting } from '../../../../src/taker/bringing/ports/waiting.ts';

const NEW: Copy = { number: 0, source: 'claude-code', path: 'returns/one.jsonl', conversation: 'one', place: 'one', stamp: 'x', read: 0, head: '', tail: '', over: false, kept: 0, next: { byte: 0, after: '', count: 0, lines: 0 }, lines: 0, left: [] };
const bytes = (text: string) => Buffer.from(text);
const said = (got: Uint8Array | 'damaged') => typeof got === 'string' ? got : Buffer.from(got).toString();
/** Puts these texts at the end of a new copy, one after the other. */
async function filled(waiting: Waiting, ...texts: string[]) {
  let copy = NEW;
  for (const text of texts) {
    const next = { ...copy, read: copy.read + Buffer.byteLength(text) };
    copy = { ...next, number: await waiting.keep(next, bytes(text)) as number };
  }
  return copy;
}

/** `again` opens the same folder after the program was started anew. */
type Side = { waiting: Waiting; again(): Waiting };
function contract(side: string, make: () => Side) {
  test(`${side} waiting: a new folder has nothing`, async () => {
    assert.deepEqual(await make().waiting.all(), { copies: [], conversations: new Map(), words: new Map(), aside: 0 });
  });
  test(`${side} waiting: what was noted and what was put at the end of a copy are there after a new start, in the order in which they began`, async () => {
    const { waiting, again } = make();
    const first = await filled(waiting, 'When does ', 'the pilot start?');
    const second = await filled(waiting, 'And the shelves?');
    const noted: Copy = { ...first, over: true, next: { byte: 9, after: 'a', count: 2, lines: 3 }, lines: 4, left: [{ from: 3, length: 4, id: 'a+1', why: 'held', calls: ['call-1'], at: '2026-12-15T08:30:00.000Z' }] };
    assert.equal(await waiting.keep(noted), first.number);
    await waiting.knows('one', { folder: '/work/returns' });
    await waiting.knows('one', { folder: '/work/returns', area: 'Halden' });
    const then = again();
    assert.deepEqual(await then.all(), { copies: [noted, second], conversations: new Map([['one', { folder: '/work/returns', area: 'Halden' }]]), words: new Map(), aside: 0 });
    assert.deepEqual([said(await then.read(first.number, 0)), said(await then.read(first.number, 10)), said(await then.read(second.number, 0))], ['When does ', 'the pilot start?', 'And the shelves?']);
  });
  test(`${side} waiting: the words of the person are there after a new start, the last one of each, and one that was taken back is not`, async () => {
    const { waiting, again } = make();
    const at = '2026-12-15T08:30:00.000Z';
    assert.equal(await waiting.says(new Map([['one', { area: 'Studio', at }], ['two', { at }], ['three', { area: 'Studio', at }]])), 'said');
    assert.equal(await waiting.says(new Map([['one', { at }], ['three', undefined], ['four', undefined]])), 'said');
    assert.deepEqual((await again().all()).words, new Map([['one', { at }], ['two', { at }]]));
  });
  test(`${side} waiting: who reads beside the one that brings gets the same bytes, takes none from it, and keeps its own`, async () => {
    const { waiting } = make();
    const [first, second] = [await filled(waiting, 'abc', 'def'), await filled(waiting, 'xyz')];
    const brings = await waiting.read(first.number, 1);
    const beside = [await waiting.readBeside(second.number, 1), await waiting.readBeside(first.number, 4), await waiting.readBeside(first.number, 6)];
    assert.equal(said(brings), 'bc');
    await waiting.read(second.number, 0);
    assert.deepEqual(beside.map(said), ['yz', 'ef', '']);
  });
  test(`${side} waiting: a copy is read from any byte on, as far as it was put there at once, and nothing comes at its end`, async () => {
    const { waiting } = make();
    const { number } = await filled(waiting, 'abc', 'def', 'ghi');
    const parts = [];
    for (const from of [0, 1, 3, 5, 8, 9]) parts.push(said(await waiting.read(number, from)));
    assert.deepEqual(parts, ['abc', 'bc', 'def', 'f', 'i', '']);
  });
  test(`${side} waiting: what was let go is gone, what follows stays, and what is missing is never given as if nothing had been there`, async () => {
    const { waiting, again } = make();
    const copy = await filled(waiting, 'abc', 'def', 'ghi');
    const { number } = copy;
    const other = await filled(waiting, 'xyz');
    assert.equal(await waiting.letGo({ ...copy, kept: 5 }), 'gone');
    await waiting.shrink();
    assert.deepEqual((await waiting.all()).copies, [{ ...copy, kept: 5 }, other]);
    assert.deepEqual([said(await waiting.read(number, 3)), said(await waiting.read(number, 5)), said(await waiting.read(number, 1)), said(await waiting.read(other.number, 0))], ['def', 'f', 'damaged', 'xyz']);
    assert.equal(said(await again().read(number, 5)), 'f');
  });
  test(`${side} waiting: what will be let go once it is safe is there after a new start, until it is noted away`, async () => {
    const { waiting, again } = make();
    const batch = { rows: [[1, 5] as [number, number]], files: [2], ask: [], after: 3 };
    assert.equal(await waiting.batch(), undefined);
    assert.equal(await waiting.batched(batch), 'noted');
    const then = again();
    assert.deepEqual(await then.batch(), batch);
    assert.deepEqual([await then.gap(), await then.gapped('a night')], ['', 'noted']);
    await then.batched(undefined);
    assert.deepEqual([await then.batch(), await then.gap()], [undefined, 'a night']);
  });
  test(`${side} waiting: the rows of a place are noted with the bytes they stand in, the first stay of each holds, and forgotten is only what they said`, async () => {
    const { waiting, again } = make();
    const number = await waiting.keep({ ...NEW, read: 3 }, bytes('abc'), new Map([['a', { stay: 'one', says: 'x' }], ['b', { stay: 'one', says: '' }]])) as number;
    await waiting.keep({ ...NEW, number, read: 6 }, bytes('def'), new Map([['b', { stay: 'two', says: 'y' }], ['c', { stay: 'two', says: 'z' }]]));
    await waiting.keep({ ...NEW, place: 'elsewhere' }, undefined, new Map([['a', { stay: 'three', says: 'w' }]]));
    const then = again();
    assert.deepEqual(await then.noted('one', ['a', 'b', 'c', 'd']), new Map([['a', { stay: 'one', says: 'x' }], ['b', { stay: 'one', says: 'y' }], ['c', { stay: 'two', says: 'z' }]]));
    await then.forget('one');
    assert.deepEqual([await then.noted('one', ['a', 'b', 'c']), await then.noted('nowhere', ['a']), await then.noted('one', ['c'])], [new Map([['a', { stay: 'one', says: '' }], ['b', { stay: 'one', says: '' }], ['c', { stay: 'two', says: '' }]]), new Map(), new Map([['c', { stay: 'two', says: '' }]])]);
    assert.deepEqual(await then.noted('elsewhere', ['a']), new Map([['a', { stay: 'three', says: 'w' }]]));
  });
}
contract('simulated', () => {
  const disk = newDisk();
  return { waiting: waitingOn(() => disk), again: () => waitingOn(() => disk) };
});

const scratch = mkdtempSync(join(tmpdir(), 'waiting-'));
const open = new Set<{ close(): void }>();
after(() => {
  for (const one of open) one.close();
  rmSync(scratch, { recursive: true, force: true });
});
const opened = (folder: string) => {
  const waiting = waitingIn(folder);
  open.add(waiting);
  return waiting;
};
const closed = (waiting: { close(): void }) => {
  open.delete(waiting);
  waiting.close();
};
const newFolder = () => mkdtempSync(join(scratch, 'taker-'));
contract('real', () => {
  const folder = newFolder();
  const waiting = opened(folder);
  return { waiting, again: () => { closed(waiting); return opened(folder); } };
});

test('real waiting: a folder has one taker', () => {
  const folder = newFolder();
  opened(folder);
  assert.throws(() => waitingIn(folder), { errcode: 5 });
});
test('real waiting: only its owner opens the folder, whether it makes it or somebody did before, for everybody', () => {
  const [made, there] = [join(newFolder(), 'records-room'), newFolder()];
  chmodSync(there, 0o755);
  for (const folder of [made, there]) {
    opened(folder);
    assert.equal(statSync(folder).mode & 0o777, 0o700);
  }
});
test('real waiting: it opens and removes no file of somebody else beside its own', async () => {
  const folder = newFolder();
  const others = ['key.pem', 'note.json', 'store.pem', 'waiting.sqlite.old', 'tools/crew.json'];
  mkdirSync(join(folder, 'tools'));
  for (const name of others) writeFileSync(join(folder, name), `this is ${name}`);
  const waiting = opened(folder);
  await waiting.letGo({ ...await filled(waiting, 'abc'), kept: 3 });
  await waiting.shrink();
  closed(waiting);
  assert.deepEqual(others.map((name) => readFileSync(join(folder, name), 'utf8')), others.map((name) => `this is ${name}`));
});
test('real waiting: what was let go gives its room back to the disk', async () => {
  const folder = newFolder();
  const waiting = opened(folder);
  const size = () => readdirSync(folder).reduce((so, name) => so + statSync(join(folder, name)).size, 0);
  // Nothing in it repeats, so it cannot be pressed.
  const text = Array.from({ length: 40_000 }, (_, n) => Math.sin(n).toString(36)).join('');
  const copy = await filled(waiting, text, text, 'the end');
  const { number, read } = copy;
  await waiting.letGo({ ...copy, kept: 1 });
  await waiting.shrink();
  const before = size();
  await waiting.letGo({ ...copy, kept: read - 3 });
  await waiting.shrink();
  assert.ok(before > text.length / 2 && size() < before / 5, `${before} and then ${size()}`);
  assert.equal(said(await waiting.read(number, read - 3)), 'end');
});
test('real waiting: much that is gone at once is taken away in small steps, also after a new start, and the disk gets it all back', async () => {
  const folder = newFolder();
  const waiting = opened(folder);
  const size = () => readdirSync(folder).reduce((so, name) => so + statSync(join(folder, name)).size, 0);
  let copy = NEW;
  // Nothing in it repeats, so it cannot be pressed.
  for (let n = 0; n < 32; n++) {
    const part = randomBytes(384 * 1024);
    copy = { ...copy, read: copy.read + part.length };
    copy.number = await waiting.keep(copy, part) as number;
  }
  const before = size();
  assert.equal(await waiting.letGo({ ...copy, kept: copy.read }), 'gone');
  assert.equal(await waiting.shrink(), 'more');
  const first = size();
  assert.ok(first > before / 2, `${before} and then ${first}`);
  closed(waiting);
  const then = opened(folder);
  let steps = 1;
  while (await then.shrink() === 'more') steps += 1;
  assert.ok(steps > 2 && size() < before / 20, `${steps} steps, from ${before} to ${size()}`);
});
const { exec } = DatabaseSync.prototype;
/** The folder opened, and the adapter's own connection. */
function openedWith(folder: string) {
  let made: DatabaseSync | undefined;
  DatabaseSync.prototype.exec = function (sql) {
    if (sql.includes('create table if not exists copies')) made = this;
    return exec.call(this, sql);
  };
  try {
    return { waiting: opened(folder), made: made! };
  } finally {
    DatabaseSync.prototype.exec = exec;
  }
}
test('real waiting: nothing is let go and no room given back while the disk has none for the journal, and nothing breaks over it', async () => {
  const { waiting, made } = openedWith(newFolder());
  // Nothing in it repeats, so it takes pages of its own, and they are given back.
  const long = Array.from({ length: 40_000 }, (_, n) => Math.sin(n).toString(36)).join('');
  const copy = await filled(waiting, long, 'def');
  const gone = { ...copy, kept: long.length };
  /** What SQLite says when it begins one of these. */
  const failing = async <T>(words: string, errcode: number, does: () => Promise<T>) => {
    made.exec = (sql) => {
      if (sql.includes(words)) throw Object.assign(new Error('database or disk is full'), { errcode });
      exec.call(made, sql);
    };
    try {
      return await does();
    } finally {
      made.exec = exec;
    }
  };
  // A full disk, a quota that is used up, and an index of the journal that cannot grow.
  for (const errcode of [13, 778, 4874]) assert.equal(await failing('commit', errcode, () => waiting.letGo(gone)), 'full');
  assert.deepEqual([(await waiting.all()).copies, said(await waiting.read(copy.number, 0))], [[copy], long]);
  assert.equal(await waiting.letGo(gone), 'gone');
  await failing('incremental_vacuum', 13, () => waiting.shrink());
  await assert.rejects(failing('commit', 10, () => waiting.letGo(gone)), { errcode: 10 });
  assert.deepEqual([(await waiting.all()).copies, said(await waiting.read(copy.number, 0)), said(await waiting.read(copy.number, long.length))], [[gone], 'damaged', 'def']);
});
test('real waiting: at a new start it takes the journal that a killed taker left, for a full disk has no room to make another', async () => {
  const folder = newFolder();
  await filled(opened(folder), 'abc');
  const as = newFolder();
  cpSync(folder, as, { recursive: true });
  const journal = () => ['-wal', '-shm'].map((end) => statSync(join(as, `waiting.sqlite${end}`)).ino);
  // A deleted file's number may go to the next new one, so a second name keeps these two.
  const kept = newFolder();
  for (const end of ['-wal', '-shm']) linkSync(join(as, `waiting.sqlite${end}`), join(kept, end));
  const before = journal();
  opened(as);
  assert.deepEqual(journal(), before);
});
test('real waiting: a write for which the disk has no room changes nothing, and the next one goes', async () => {
  const folder = newFolder();
  closed(opened(folder));
  // SQLite says the same of a file that has reached its size as of a full disk. The size stands only for this connection.
  const { waiting, made } = openedWith(folder);
  const copy = await filled(waiting, 'abc');
  const text = Array.from({ length: 40_000 }, (_, n) => Math.cos(n).toString(36)).join('');
  made.exec('pragma max_page_count = 10');
  assert.deepEqual([await waiting.keep({ ...copy, read: 3 + text.length }, bytes(text)), await waiting.keep({ ...NEW, read: text.length }, bytes(text)), await waiting.knows(text, {})], ['full', 'full', 'full']);
  assert.deepEqual(await waiting.all(), { copies: [copy], conversations: new Map(), words: new Map(), aside: 0 });
  made.exec('pragma max_page_count = 100000');
  assert.equal(await waiting.keep({ ...copy, read: 3 + text.length }, bytes(text)), copy.number);
  assert.deepEqual([said(await waiting.read(copy.number, 1)), said(await waiting.read(copy.number, 3))], ['bc', text]);
});

/** A folder with one copy, changed by somebody while no taker runs. */
async function changed(how: (path: string) => void) {
  const folder = newFolder();
  const waiting = opened(folder);
  const copy = await filled(waiting, 'When does the pilot start? '.repeat(100));
  closed(waiting);
  how(join(folder, 'waiting.sqlite'));
  return { folder, copy, waiting: opened(folder) };
}
test('real waiting: a copy in which a byte has changed is damaged, and no other text comes out', async () => {
  const { copy, waiting } = await changed((path) => {
    const file = new DatabaseSync(path);
    const { bytes: was } = file.prepare('select bytes from stretches').get() as { bytes: Uint8Array };
    for (let at = 0; at < was.length; at++) {
      const is = Uint8Array.from(was);
      is[at]! ^= 1;
      file.prepare('insert into copies select ?, about from copies where number = 1').run(1000 + at);
      file.prepare('insert into stretches values (?, 0, 2700, ?)').run(1000 + at, is);
    }
    file.close();
  });
  const whole = said(await waiting.read(copy.number, 0));
  const others = (await waiting.all()).copies.filter(({ number }) => number !== copy.number);
  assert.ok(others.length > 20 && whole.startsWith('When'));
  for (const { number } of others) {
    const got = said(await waiting.read(number, 0));
    assert.ok(got === 'damaged' || got === whole, `byte ${number - 1000}`);
  }
});
test('real waiting: a file that is no database any more is put beside, and an empty one takes its place', async () => {
  const { folder, waiting } = await changed((path) => writeFileSync(path, 'no database. '.repeat(1000)));
  const { copies, aside } = await waiting.all();
  assert.deepEqual([copies, aside, readFileSync(join(folder, 'waiting.sqlite.damaged-1'), 'utf8').slice(0, 12)], [[], 1, 'no database.']);
  closed(waiting);
  writeFileSync(join(folder, 'waiting.sqlite'), 'and again no database. '.repeat(1000));
  assert.equal((await opened(folder).all()).aside, 2);
});
test('real waiting: what was noted before a power cut is there, from the journal beside the file', async () => {
  const folder = newFolder();
  const copy = await filled(opened(folder), 'abc');
  const as = newFolder();
  cpSync(folder, as, { recursive: true });
  assert.ok(existsSync(join(as, 'waiting.sqlite-wal')));
  assert.deepEqual((await opened(as).all()).copies, [copy]);
});
