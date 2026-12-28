import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { zstdDecompressSync } from 'node:zlib';
import { asks, started } from '../driver/program.ts';
import { hasChosen } from '../driver/person.ts';

const folder = mkdtempSync(join(tmpdir(), 'search-'));
mkdirSync(join(folder, '.config/areas'), { recursive: true });
writeFileSync(join(folder, '.config/areas/This computer.txt'), 'kestrel\n');
writeFileSync(join(folder, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'] }));
hasChosen(folder);
const running: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of running) await one.kill();
  rmSync(folder, { recursive: true, force: true });
});

const start = (name: string, on = folder, env = {}) => {
  const program = started(`src/store/programs/${name}.ts`, on, { env });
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
const area = () => join(folder, 'areas', readdirSync(join(folder, 'areas'))[0]!);
const find = async (word: string) => {
  const reader = start('reader', area(), { AREA: 'Halden' });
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
  assert.equal(statSync(area()).mode & 0o077, 0);
});

test('an index of the form before answers until the new one lacks nothing, and goes then', async () => {
  for (const more of ['', '-wal', '-shm']) renameSync(join(area(), `index.2.sqlite${more}`), join(area(), `index.sqlite${more}`));
  const writer = start('writer');
  const names = () => readdirSync(area()).filter((name) => /^index.*sqlite$/.test(name));
  // One week for each step.
  assert.equal(await writer.ask({ do: 'index' }), 'more');
  assert.deepEqual([names(), await find('forklifts')], [['index.2.sqlite', 'index.sqlite'], ['one', 'two']]);
  assert.equal(await index(writer), 'done');
  assert.deepEqual([names(), await find('forklifts')], [['index.2.sqlite'], ['one', 'two']]);
  await writer.kill();
});

test('the shipped reader looks at the card itself, whoever let the question through', async () => {
  const reader = start('reader', area(), { AREA: 'Halden' });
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
  const path = join(area(), 'index.2.sqlite');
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
  const other = join(folder, 'other');
  cpSync(join(folder, '.config/areas'), join(other, '.config/areas'), { recursive: true });
  hasChosen(other);
  const writer = start('writer', other);
  assert.deepEqual(await writer.ask(take('one', '11-03', 'The forklift.')), [{ said: 'here', area: 'Halden' }]);
  await writer.kill();
  const its = join(other, 'areas', readdirSync(join(other, 'areas'))[0]!);
  writeFileSync(join(its, 'index.2.sqlite'), '');
  const reader = start('reader', its, { AREA: 'Halden' });
  assert.equal((await reader.ask(asks('Halden', { words: ['forklift'] })) as { reason?: string }).reason, 'no-index');
  await reader.kill();
  assert.equal(existsSync(join(its, 'index.2.sqlite.damaged')), false);
});

test('an index with damaged bytes, which only the reader sees, is told by it, and the writer makes it again', async () => {
  const path = join(area(), 'index.2.sqlite');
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

test('no byte outside the folder for what is kept apart holds an ID number, nor the command that brought it an index and an hour before', async () => {
  const [ID, COMMAND] = ['44051401359', 'cat wrenlocker.csv'];
  const own = mkdtempSync(join(folder, 'apart-'));
  cpSync(join(folder, '.config/areas'), join(own, '.config/areas'), { recursive: true });
  hasChosen(own);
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
  const at = join(own, 'areas', readdirSync(join(own, 'areas'))[0]!);
  const reader = start('reader', at, { AREA: 'Halden' });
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
  const holding = (what: string) => readdirSync(own, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => join(one.parentPath, one.name)).filter((path) => [readFileSync(path), ...unpacked(path)].some((all) => all.includes(what))).map((path) => path.slice(at.length + 1));
  const [numbers, commands] = [holding(ID), holding(COMMAND)];
  assert.ok(numbers.length > 1 && numbers.includes(`apart/files/${sum}`) && commands.length, String([numbers, commands]));
  assert.deepEqual([...numbers, ...commands, ...holding('wrenlocker')].filter((path) => !path.startsWith('apart/')), []);
  assert.ok(holding('forklift').some((path) => path.startsWith('records/')));
});
