import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { ownTool } from '../driver/own-tool.ts';
import { hasChosen } from '../driver/person.ts';
import { started } from '../driver/program.ts';
import { startedStore } from '../driver/store.ts';
import { startedTaker } from '../driver/taker.ts';
import week from '../saved-messages/older-week.json' with { type: 'json' };

const home = mkdtempSync(join(tmpdir(), 'older-lists-'));
const TOOL = ownTool(home);
const running: { kill(): Promise<void> }[] = [];
const run = <T extends { kill(): Promise<void> }>(one: T) => { running.push(one); return one; };
after(async () => {
  for (const one of running) await one.kill();
  rmSync(home, { recursive: true, force: true });
});
/** Runs a shipped program in this home, and says what it printed. */
const runs = (path: string, ...typed: string[]) => new Promise<{ code: number; lines: string[] }>((done) => {
  execFile(process.execPath, [resolve(path), ...typed], { cwd: home, env: { ...process.env, HOME: home } }, (error, said) => done({ code: Number(error?.code ?? 0), lines: said.trimEnd().split('\n') }));
});
const sum = (text: string) => createHash('sha256').update(text).digest('hex');
/** The line of a file that hangs on the thing of this line. */
const fileLine = (line: string, name: string, bytes: string) => {
  const [kind, id, ...its] = line.split('\t');
  return [kind, `${id}/file/${sum(name)}`, ...its.slice(0, 4), `${Buffer.byteLength(bytes)}`, `sha256:${sum(bytes)}`, '', ''].join('\t');
};
/** As an older archive writes them: last of all, what says that they are whole. */
const writes = (folder: string, lists: Record<string, string[]>) => {
  const all = Object.entries(lists).map(([name, lines]) => ({ name: `${name}.tsv`, lines, text: lines.map((line) => `${line}\n`).join('') }));
  for (const { name, text } of all) writeFileSync(join(home, folder, name), text);
  writeFileSync(join(home, folder, 'lists.tsv'), all.map(({ name, lines, text }) => `${name}\t${lines.length}\tsha256:${sum(text)}\n`).toSorted().join(''));
};
const read = (folder: string, name: string) => readFileSync(join(home, folder, `${name}.tsv`), 'utf8').split('\n').slice(0, -1);

test('the shipped programs write the lists of what an older archive handed over, for an agent without what is kept apart, and compare them', async () => {
  mkdirSync(join(home, '.config/areas'), { recursive: true });
  writeFileSync(join(home, '.config/areas/This computer.txt'), 'kestrel\n');
  writeFileSync(join(home, '.config/areas/Harbour.json'), JSON.stringify({ area: 1, name: 'Harbour', agents_on: ['this computer'], sources: [{ kind: 'older', on: 'this computer' }] }));
  const own = join(home, '.local/share/records-room');
  mkdirSync(join(own, 'tools'), { recursive: true, mode: 0o755 });
  writeFileSync(join(own, 'older-floor.txt'), '0\n');
  const [first, second] = ['teams/quay/1', 'mail/<m1@harbour.example>'].map((id) => ({
    item: week.offers.find((one) => one.id === id)!, words: week.offers.find((one) => one.id === id)!.words!, thing: week.things.find((line) => line.split('\t')[1] === id)!, writer: week.writers.find((line) => line.split('\t')[1] === id)!,
  })) as [{ item: object; thing: string; writer: string; words: string }, { item: object; thing: string; writer: string; words: string }];
  const PLAN = 'the quay, seen from above';
  const has = join(home, 'cabinet.json');
  writeFileSync(has, JSON.stringify({ series: 'one', items: [{ ...first.item, at: 1, files: [{ name: 'plan of the quay.png', bytes: PLAN.length, sum: sum(PLAN) }] }, { ...second.item, at: 2, apart: true }], files: { [`teams/quay/1 plan of the quay.png`]: PLAN } }), { mode: 0o644 });
  writeFileSync(join(own, 'tools/cabinet.json'), JSON.stringify({ tool: 'cabinet', start: [process.execPath, TOOL, has], older: true }), { mode: 0o644 });
  hasChosen(home);
  const store = run(await startedStore(home));
  const taker = run(startedTaker(home, store.port, 200));
  await taker.noted(undefined, (note) => (note.tools as Record<string, { here: number }> | undefined)?.cabinet?.here === 2);
  const records = (...typed: string[]) => runs('src/asker/programs/records.ts', home, '127.0.0.1', `${store.port}`, 'kestrel', ...typed);

  const its = [first.thing, ...[fileLine(first.thing, 'words', first.words), fileLine(first.thing, 'plan of the quay.png', PLAN)].toSorted()];
  // The folder is named from where somebody stands, and the store stands somewhere else.
  const wrote = await records('older', 'lists', 'ours');
  assert.deepEqual([wrote.code, wrote.lines.at(-1), read('ours', 'things'), read('ours', 'writers')], [0, 'What is kept apart, if there is any, and whether a file is gone from the disk, only the person can compare: records open older lists <folder>', its, [first.writer]]);
  assert.equal(statSync(join(home, 'ours')).mode & 0o077, 0);
  assert.equal((await records('open', 'older', 'lists', 'other')).code, 4);

  // With `apart` it says one thing more of itself, and all it holds beside the words is flat.
  const { at: _, area: __, was: ___, words: ____, original: _____, files: ______, ...says } = { ...second.item, apart: true } as Record<string, unknown>;
  const rest = sum(JSON.stringify(Object.fromEntries(Object.entries(says).toSorted(([a], [b]) => a < b ? -1 : 1))));
  const apart = second.thing.split('\t').with(5, 'apart').with(9, rest).join('\t');
  const itsApart = [apart, fileLine(apart, 'words', second.words)];
  mkdirSync(join(home, 'theirs'));
  const theirs = { things: [...itsApart, ...its], writers: [second.writer, first.writer], forgotten: [], places: [] };
  writes('theirs', theirs);
  const compares = () => runs('src/store/programs/compare-lists.ts', 'ours', 'theirs');
  assert.deepEqual([(await compares()).code, read('ours', 'differences')], [3, []]);

  // What the store asks once the person has given the passphrase.
  const lists = run(started('src/store/programs/lists.ts', home));
  lists.say({ n: 1, ask: { folder: join(home, 'ours'), areas: ['Harbour'], zone: 'UTC', withApart: true, upTo: 1_000_000, whose: {} } });
  const { answer } = JSON.parse(await lists.next() ?? '{}') as { answer: { isWhole: boolean; lines: string[] } };
  assert.deepEqual([answer.isWhole, answer.lines.includes('Kept apart are 1 of these things: Harbour 1'), read('ours', 'things')], [true, true, [...itsApart, ...its]]);
  assert.deepEqual([(await compares()).code, read('ours', 'differences')], [0, []]);
  writes('theirs', { ...theirs, writers: [second.writer.replace('another person', 'typed'), first.writer] });
  assert.deepEqual([(await compares()).code, read('ours', 'differences').map((line) => line.split('\t').slice(0, 3))], [1, [["no longer the person's", 'mail', 'mail/<m1@harbour.example>']]]);
  assert.deepEqual([readdirSync(join(home, 'theirs')).length, readdirSync(join(home, 'ours')).some((name) => name.endsWith('.part'))], [5, false]);
  rmSync(join(home, 'theirs/lists.tsv'));
  assert.deepEqual(await compares(), { code: 2, lines: ['Nothing was compared. These lists are missing:', '  lists.tsv of the older archive'] });
  // Nothing is written over the lists of the other side.
  assert.deepEqual([(await records('older', 'lists', 'theirs')).code, readdirSync(join(home, 'theirs')).length], [1, 4]);
});
