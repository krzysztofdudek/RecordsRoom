import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { zstdDecompressSync } from 'node:zlib';
import { asks, started } from '../driver/program.ts';
import { homeOf, indexesOf, newArchive } from '../driver/home.ts';

const scratch = mkdtempSync(join(tmpdir(), 'search-'));
const CARD = { Halden: { agents_on: ['this computer'] } };
const folder = newArchive(join(scratch, 'first'), 'kestrel', CARD);
const running: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of running) await one.kill();
  rmSync(scratch, { recursive: true, force: true });
});

const start = (name: string, on = folder, env = {}) => {
  const program = started(`src/store/programs/${name}.ts`, homeOf(on), { env });
  running.push(program);
  return {
    kill: program.kill,
    /** Without waiting for what it answers. */
    send: (...all: object[]) => { for (const ask of all) program.say({ n: 0, ask }); },
    /** What it answers, or nothing when it ended. */
    ask: async (ask: object) => {
      program.say({ n: 1, ask });
      for (let line = await program.next(); line !== undefined; line = await program.next()) {
        const said = JSON.parse(line) as { n?: number; answer?: unknown };
        if (said.n) return said.answer;
      }
      return undefined;
    },
  };
};
const take = (id: string, day: string, content: string) => ({ do: 'take', computer: 'kestrel', things: [{ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: `2026-${day}T08:00:00.000Z`, text: JSON.stringify({ type: 'user', uuid: id, message: { role: 'user', content } }) }] });
const index = async (writer: ReturnType<typeof start>) => {
  let said = await writer.ask({ do: 'index' });
  while (said === 'more') said = await writer.ask({ do: 'index' });
  return said;
};
let held = 0;
/** By which this file is told from any other that ever stands in its place. A deleted file's number may go to the next new one, so a second name keeps the file. */
const numberOf = (path: string) => {
  linkSync(path, join(scratch, `held ${held++}`));
  return statSync(path).ino;
};
/** The one area of an archive, and the folder of its index. */
const area = (of = folder) => join(of, 'areas', readdirSync(join(of, 'areas'))[0]!);
const indexOf = (of = folder) => join(indexesOf(of), basename(area(of)));
const find = async (word: string) => {
  const reader = start('reader', folder, { AREA: 'Halden' });
  const { results, reason } = await reader.ask(asks('Halden', { words: [word] })) as { results?: { id: { outside: string } }[]; reason?: string };
  await reader.kill();
  return reason ?? results!.map((one) => one.id.outside).toSorted();
};

test('the shipped writer makes the index, the shipped reader finds in it, and only this account may open it', async () => {
  const writer = start('writer');
  for (const [id, day, text] of [['one', '11-03', 'Forklift quillbarrow.'], ['two', '11-10', 'The forklift and the ledger.']] as const) assert.deepEqual(await writer.ask(take(id, day, text)), [{ said: 'here', area: 'Halden' }]);
  assert.equal(await index(writer), 'done');
  assert.deepEqual(await find('forklifts'), ['one', 'two']);
  await writer.kill();
  assert.deepEqual([statSync(area()).mode & 0o077, statSync(indexOf()).mode & 0o077], [0, 0]);
});

test('writing an index anew that would take longer than a step may is told of first, and done when the time is given', async () => {
  const file = new DatabaseSync(join(indexOf(), 'index.2.sqlite'));
  file.exec('update state set left = 1');
  file.close();
  const writer = start('writer');
  const { takes } = await writer.ask({ do: 'index', within: 0 }) as { takes: number };
  assert.ok(takes > 0);
  assert.equal(await writer.ask({ do: 'index', within: takes }), 'done');
  assert.equal(await writer.ask({ do: 'index', within: 0 }), 'done');
  await writer.kill();
});

test('what an earlier release did not make in an index is made before the writer answers anything', async () => {
  const path = join(indexOf(), 'index.2.sqlite');
  const has = () => {
    const file = new DatabaseSync(path);
    const found = file.prepare("select count(*) as n from sqlite_master where name = 'by_thing'").get()!.n;
    file.close();
    return found;
  };
  const file = new DatabaseSync(path);
  file.exec('drop index by_thing');
  file.close();
  const writer = start('writer');
  assert.equal(await writer.ask({ do: 'look' }), 'told');
  assert.equal(has(), 1);
  // Left open, with its journal, as the tests after this one find it.
  assert.equal(await index(writer), 'done');
  await writer.kill();
});

test('an index of the form before answers until the new one lacks nothing, and goes then', async () => {
  for (const more of ['', '-wal', '-shm']) renameSync(join(indexOf(), `index.2.sqlite${more}`), join(indexOf(), `index.sqlite${more}`));
  const writer = start('writer');
  const names = () => readdirSync(indexOf()).filter((name) => /^index.*sqlite$/.test(name));
  // One week for each step.
  assert.equal(await writer.ask({ do: 'index' }), 'more');
  assert.deepEqual([names(), await find('forklifts')], [['index.2.sqlite', 'index.sqlite'], ['one', 'two']]);
  assert.equal(await index(writer), 'done');
  assert.deepEqual([names(), await find('forklifts')], [['index.2.sqlite'], ['one', 'two']]);
  await writer.kill();
});

test('the shipped reader looks at the card itself, whoever let the question through', async () => {
  const reader = start('reader', folder, { AREA: 'Halden' });
  const { card, ...question } = asks('Halden', { words: ['forklift'] });
  const said = [];
  for (const one of [card, { ...card, read_by: ['mill'] }, { ...card, name: 'Studio' }]) said.push((await reader.ask({ ...question, card: one }) as { reason?: string }).reason);
  await reader.kill();
  assert.deepEqual(said, [undefined, 'not-allowed', 'not-allowed']);
});

test('of a text that the records lost no letter and no sign is left in the index or its journal, also when the writer ends over it', async () => {
  const before = start('writer');
  // In turns, so that the words of both weeks come together in one part of the word index, and many pages of it begin with one that goes.
  const many = (word: string, n: number) => Array.from({ length: 1000 }, (_, m) => `${word}${n}x${m}`).join(' ');
  for (let n = 0; n < 10; n++) {
    before.send(take(`lost ${n}`, '11-03', many('Quillen', n)), take(`kept ${n}`, '11-10', many('Barrow', n)));
    assert.equal(await index(before), 'done');
  }
  await before.kill();
  const path = join(indexOf(), 'index.2.sqlite');
  const file = new DatabaseSync(path, { readOnly: true });
  const { sign } = file.prepare("select units.sign from units join things on number = unit / 8 where id = 'one'").get() as { sign: string };
  file.close();
  const bytes = () => Buffer.concat(['', '-wal', '.new'].map((more) => existsSync(`${path}${more}`) && statSync(`${path}${more}`).isFile() ? readFileSync(`${path}${more}`) : Buffer.alloc(0)));
  const stands = () => ['Forklift quill', 'quillbarrow', 'quill', 'Quill', sign.slice(-10)].filter((one) => bytes().includes(one));
  assert.equal(stands().length, 5, 'before, all of it is there');
  const records = join(area(), 'records');
  for (const name of readdirSync(records)) if (name.startsWith('2026-11-02')) rmSync(join(records, name));
  // Something lies where the new file is made.
  mkdirSync(`${path}.new/taken`, { recursive: true });
  assert.equal(await index(start('writer')), undefined);
  assert.notDeepEqual(stands(), []);
  rmSync(`${path}.new`, { recursive: true });
  const writer = start('writer');
  assert.equal(await index(writer), 'done');
  assert.deepEqual(stands(), []);
  assert.deepEqual([await find('forklift'), await find('quillbarrow')], [['two'], []]);
  await writer.kill();
});

test('a reader that comes while the index is made says that there is none, and leaves it alone', async () => {
  const other = newArchive(join(scratch, 'other'), 'kestrel', CARD);
  const writer = start('writer', other);
  assert.deepEqual(await writer.ask(take('one', '11-03', 'The forklift.')), [{ said: 'here', area: 'Halden' }]);
  await writer.kill();
  const its = indexOf(other);
  mkdirSync(its, { recursive: true });
  writeFileSync(join(its, 'index.2.sqlite'), '');
  const reader = start('reader', other, { AREA: 'Halden' });
  assert.equal((await reader.ask(asks('Halden', { words: ['forklift'] })) as { reason?: string }).reason, 'no-index');
  await reader.kill();
  assert.equal(existsSync(join(its, 'index.2.sqlite.damaged')), false);
});

test('an index with damaged bytes, which only the reader sees, is told by it, and the writer makes it again', async () => {
  const path = join(indexOf(), 'index.2.sqlite');
  const at = readFileSync(path).indexOf('The forklift and the ledger.');
  const file = openSync(path, 'r+');
  writeSync(file, Buffer.alloc(512, 0xff), 0, 512, at - at % 4096);
  closeSync(file);
  assert.equal(await find('forklift'), 'failed');
  assert.equal(await index(start('writer')), undefined);
  const writer = start('writer');
  assert.equal(await index(writer), 'done');
  assert.deepEqual(await find('forklift'), ['two']);
  await writer.kill();
});

test('an index that somebody deletes under the writer is noticed at the next look and made again, and nothing goes into a file that nobody can open', async () => {
  const writer = start('writer');
  const hears = () => writer.ask({ do: 'heard', computer: 'kestrel', said: { areas: {} } });
  assert.deepEqual([await hears(), await index(writer)], ['noted', 'done']);
  rmSync(join(indexesOf(folder), '..'), { recursive: true });
  assert.deepEqual([await hears(), await index(writer), await hears()], ['no index', 'done', 'noted']);
  assert.deepEqual(await find('forklift'), ['two']);
  await writer.kill();
});

test('an index that knows more than the archive, or was made in another life of it, goes, and what the archive has is found', async () => {
  const own = newArchive(join(scratch, 'brought back'), 'kestrel', CARD);
  const finds = async (word: string) => {
    const reader = start('reader', own, { AREA: 'Halden' });
    const { results } = await reader.ask(asks('Halden', { words: [word] })) as { results?: { id: { outside: string } }[] };
    await reader.kill();
    return results?.map((one) => one.id.outside);
  };
  const brings = async (id: string, text: string) => {
    const writer = start('writer', own);
    await writer.ask(take(id, '11-10', text));
    assert.equal(await index(writer), 'done');
    await writer.kill();
  };
  await brings('kept', 'The forklift.');
  cpSync(own, join(scratch, 'backup'), { recursive: true });
  await brings('lost', 'The forklift and the scanner.');
  assert.deepEqual([(await finds('forklift'))?.toSorted(), await finds('scanner')], [['kept', 'lost'], ['lost']]);
  const made = () => { const file = new DatabaseSync(join(indexOf(own), 'index.2.sqlite'), { readOnly: true }); const { name } = file.prepare('select name from life').get() as { name: string }; file.close(); return [name, numberOf(join(indexOf(own), 'index.2.sqlite'))]; };
  const [, first] = made();
  rmSync(own, { recursive: true });
  cpSync(join(scratch, 'backup'), own, { recursive: true });
  const back = start('writer', own);
  assert.equal(await index(back), 'done');
  await back.kill();
  assert.deepEqual([await finds('forklift'), await finds('scanner')], [['kept'], []]);

  const [before, one] = made();
  // SQLite leaves copies of the rows that it deletes, so the file itself has to be another one.
  assert.notEqual(one, first);
  const state = new DatabaseSync(join(own, 'state.sqlite'));
  state.prepare("insert into nights values ('life', ?) on conflict (what) do update set said = excluded.said").run(JSON.stringify('another'));
  state.close();
  await brings('next', 'The next forklift.');
  const [now, other] = made();
  assert.deepEqual([before, now, one === other, (await finds('forklift'))?.toSorted()], ['', 'another', false, ['kept', 'next']]);
});

test('the index that an earlier release left among the records goes to its new place with its journal, and none stays that no deletion would reach', async () => {
  const [mine, old] = [indexOf(), area()];
  const names = (at: string) => existsSync(at) ? readdirSync(at).filter((name) => name.startsWith('index.')).toSorted() : [];
  const left = async () => { const writer = start('writer'); await writer.ask({ do: 'look' }); await writer.kill(); return [names(mine), names(old)]; };
  // As a writer leaves it that was killed: what came last stands in the journal alone.
  const writer = start('writer');
  await writer.ask(take('last', '11-10', 'The last wrenlocker.'));
  assert.equal(await index(writer), 'done');
  await writer.kill();
  assert.ok(statSync(join(mine, 'index.2.sqlite-wal')).size > 0);
  for (const name of names(mine)) renameSync(join(mine, name), join(old, name));
  mkdirSync(join(indexesOf(folder), 'aaaaaaaaaaaa'));
  assert.deepEqual(await left(), [['index.2.sqlite'], []]);
  assert.deepEqual([await find('wrenlocker'), existsSync(join(indexesOf(folder), 'aaaaaaaaaaaa'))], [['last'], false]);
  // The new place has one already, and here lies another, as when somebody went back to the old release for a while.
  const ino = numberOf(join(mine, 'index.2.sqlite'));
  cpSync(join(mine, 'index.2.sqlite'), join(old, 'index.2.sqlite'));
  assert.deepEqual([await left(), statSync(join(mine, 'index.2.sqlite')).ino], [[['index.2.sqlite'], []], ino]);
  // What is damaged is made again.
  for (const spoil of [(path: string) => writeFileSync(path, 'x'.repeat(8192)), (path: string) => writeFileSync(`${path}.damaged`, '')]) {
    renameSync(join(mine, 'index.2.sqlite'), join(old, 'index.2.sqlite'));
    for (const name of names(mine)) rmSync(join(mine, name));
    spoil(join(old, 'index.2.sqlite'));
    assert.deepEqual(await left(), [[], []]);
    const again = start('writer');
    assert.equal(await index(again), 'done');
    await again.kill();
    assert.deepEqual(await find('wrenlocker'), ['last']);
  }
});

test('no byte outside the folder for what is kept apart holds an ID number, nor the command that brought it an index and an hour before', async () => {
  const [ID, COMMAND] = ['44051401359', 'cat wrenlocker.csv'];
  const own = newArchive(join(scratch, 'apart'), 'kestrel', CARD);
  const line = (id: string, role: string, block: object) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: '2026-12-10T08:00:00.000Z', text: JSON.stringify({ type: role, uuid: id, message: { role, id, content: [block] } }) });
  const bytes = Buffer.from(`Lena Brandt,${ID}`);
  const sum = createHash('sha256').update(bytes).digest('hex');
  const rest = { ...line('rest', 'user', { type: 'tool_result', tool_use_id: 'c3', content: 'See the file.' }), files: [{ of: 'rest', sum, size: bytes.length }] };
  const deliver = async (writer: ReturnType<typeof start>, ...things: object[]) => assert.deepEqual(await writer.ask({ do: 'take', computer: 'kestrel', things }), things.map(() => ({ said: 'here', area: 'Halden' })));
  const first = start('writer', own);
  await deliver(first, line('asks', 'user', { type: 'text', text: 'Who drives the forklift?' }), line('lists', 'assistant', { type: 'tool_use', id: 'c2', name: 'Bash', input: { command: COMMAND } }));
  await index(first);
  await first.kill();
  const writer = start('writer', own);
  assert.deepEqual(await writer.ask({ do: 'part', computer: 'kestrel', part: { area: 'Halden', source: 'claude-code', sum, size: bytes.length, from: 0, bytes: bytes.toString('base64') } }), { said: 'parts', upTo: bytes.length });
  await deliver(writer, line('listed', 'user', { type: 'tool_result', tool_use_id: 'c2', content: `Lena Brandt,${ID}` }), rest);
  await index(writer);
  const reader = start('reader', own, { AREA: 'Halden' });
  const { results } = await reader.ask(asks('Halden', { words: ['wrenlocker'] })) as { results: unknown[] };
  assert.deepEqual(results, []);
  await reader.kill();
  await writer.kill();
  /** What was packed lies there pressed together. */
  const unpacked = (path: string) => {
    if (!/records\/[^/]*\.sqlite$/.test(path)) return [];
    const file = new DatabaseSync(path, { readOnly: true });
    const blocks = file.prepare('select bytes from blocks').all() as { bytes: Uint8Array }[];
    file.close();
    return blocks.map((one) => zstdDecompressSync(one.bytes));
  };
  const holding = (what: string) => readdirSync(homeOf(own), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => join(one.parentPath, one.name)).filter((path) => [readFileSync(path), ...unpacked(path)].some((all) => all.includes(what))).map((path) => path.replace(`${area(own)}/`, '').replace(`${indexOf(own)}/`, ''));
  const [numbers, commands] = [holding(ID), holding(COMMAND)];
  assert.ok(numbers.length > 1 && numbers.includes(`apart/files/${sum}`) && commands.length, String([numbers, commands]));
  assert.deepEqual([...numbers, ...commands, ...holding('wrenlocker')].filter((path) => !path.startsWith('apart/')), []);
  assert.ok(holding('forklift').some((path) => path.startsWith('records/')));
});
