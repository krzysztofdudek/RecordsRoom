import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { listsOn } from '../../../../sim/ports/store/older/older-lists.ts';
import { listsIn } from '../../../../src/store/older/adapters/older-lists/folder.ts';
import type { OlderLists } from '../../../../src/store/older/offers.ts';

const summedUp = (lines: string[]) => ({ lines: lines.length, sum: `sha256:${createHash('sha256').update(lines.map((line) => `${line}\n`).join('')).digest('hex')}` });

/** `open` is a start on the same folder, on a disk with room for all or, with a 0, for nothing, and `names` are those of what lies there, or nothing when it was never made. */
function contract(side: string, make: () => { open(room?: number): OlderLists; names(): string[] | undefined }) {
  test(`${side} older-lists: lines come out in the order of their bytes, each as often as it was put in`, () => {
    const { open, names } = make();
    const lists = open();
    lists.begin();
    const [one, other] = [lists.sorting(), lists.sorting()];
    // A sign behind the first plane comes before U+FF5E in the memory of JavaScript, and behind it in bytes.
    const lines = ['b\t2', 'b\t10', 'b', 'a\u00e9', 'az', '\u{1f600}', '\uff5e', '', 'b\t2', ...Array.from({ length: 60 }, (_, n) => `line ${(n * 37) % 60} of the ledger`)];
    for (const line of lines) one.put(line);
    other.put('of another');
    assert.deepEqual([...one.all()], lines.toSorted((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))));
    assert.deepEqual([[...other.all()], [...open().sorting().all()], names() ?? []], [['of another'], [], []]);
  });

  test(`${side} older-lists: a list stands as it was written until another one is whole, also after a start`, () => {
    const { open, names } = make();
    const lists = open();
    const lines = ['line\tone\t\u00e9', '', ...Array.from({ length: 3000 }, (_, n) => `row\t${n}\t${'x'.repeat(200)}\u{1f600}`)];
    lists.begin();
    assert.deepEqual(lists.write('things.tsv', lines), summedUp(lines));
    assert.deepEqual([lists.read('things.tsv'), lists.summed('things.tsv')], [undefined, undefined]);
    lists.settle();
    assert.deepEqual([lists.summed('things.tsv'), open().summed('things.tsv')], [summedUp(lines), summedUp(lines)]);
    assert.deepEqual([[...lists.read('things.tsv')!], [...open().read('things.tsv')!]], [lines, lines]);
    lists.write('things.tsv', ['another']);
    lists.write('writers.tsv', ['another']);
    lists.drop();
    lists.settle();
    assert.deepEqual([[...open().read('things.tsv')!], names()], [lines, ['things.tsv']]);
    lists.write('things.tsv', []);
    lists.settle();
    assert.deepEqual([[...open().read('things.tsv')!], lists.isShort()], [[], false]);
    assert.deepEqual(lists.summed('things.tsv'), summedUp([]));
  });

  test(`${side} older-lists: what is given last stands only beside the lists that it was written with`, () => {
    const { open, names } = make();
    const lists = open();
    lists.begin();
    lists.write('lists.tsv', ['of these']);
    lists.write('things.tsv', ['one']);
    lists.settle('lists.tsv');
    assert.deepEqual([names()!.toSorted(), [...lists.read('lists.tsv')!]], [['lists.tsv', 'things.tsv'], ['of these']]);
    lists.write('things.tsv', ['another']);
    lists.settle('lists.tsv');
    assert.deepEqual([names(), [...lists.read('things.tsv')!]], [['things.tsv'], ['another']]);
  });

  test(`${side} older-lists: a disk that came down to its floor is said, and what was written goes`, () => {
    const { open, names } = make();
    const before = open();
    before.begin();
    before.write('things.tsv', ['one']);
    before.settle();
    const lists = open(0);
    lists.begin();
    assert.equal(lists.isShort(), false);
    const sorting = lists.sorting();
    for (let n = 0; n < 60; n++) sorting.put(`line ${n} of the ledger`);
    lists.write('things.tsv', sorting.all());
    assert.equal(lists.isShort(), true);
    lists.drop();
    assert.deepEqual([names(), [...open().read('things.tsv')!]], [['things.tsv'], ['one']]);
  });

  test(`${side} older-lists: whoever only reads changes nothing there`, () => {
    const { open, names } = make();
    const lists = open();
    assert.deepEqual([lists.read('things.tsv'), lists.summed('things.tsv'), lists.place(), names()], [undefined, undefined, undefined, undefined]);
    lists.begin();
    assert.equal(typeof lists.place(), 'string');
  });
}

contract('simulated', () => {
  const folders = new Map<string, Map<string, string[]>>();
  return { open: (lines = Infinity) => listsOn(folders, 'lists', { lines }), names: () => folders.has('lists') ? [...folders.get('lists')!.keys()] : undefined };
});

const scratch = mkdtempSync(join(tmpdir(), 'lists-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
/** So little is held in the memory that a few lines go to the disk. */
const ROOM = 100;
contract('real', () => {
  const folder = join(mkdtempSync(join(scratch, 'one-')), 'lists');
  return { open: (room = 1) => listsIn(folder, room ? 0 : Infinity, ROOM), names: () => existsSync(folder) ? readdirSync(folder).toSorted() : undefined };
});

test('real older-lists: what a stop left half made goes at the next start, nothing else does, and only this account may read the lists', () => {
  const folder = join(scratch, 'stopped');
  const lists = listsIn(folder, 0, ROOM);
  lists.begin();
  lists.write('things.tsv', ['one']);
  lists.settle();
  lists.write('things.tsv', ['half']);
  const sorting = lists.sorting();
  for (let n = 0; n < 30; n++) sorting.put(`line ${n} of the ledger`);
  assert.ok(readdirSync(folder).length > 4);
  writeFileSync(join(folder, 'my own.part'), 'x');
  writeFileSync(join(folder, 'things.tsv.1.part'), 'of another program');
  listsIn(folder, 0).begin();
  assert.deepEqual(readdirSync(folder).toSorted(), ['my own.part', 'things.tsv']);
  assert.deepEqual([folder, join(folder, 'things.tsv')].map((path) => statSync(path).mode & 0o077), [0, 0]);
});

test('real older-lists: whoever stops while the lists get their names leaves none of them as whole, and another way to a folder leads to the same place', () => {
  const folder = join(scratch, 'halfway');
  const lists = listsIn(folder, 0, ROOM);
  lists.begin();
  for (const name of ['things.tsv', 'lists.tsv']) lists.write(name, ['one']);
  lists.settle('lists.tsv');
  mkdirSync(join(folder, 'writers.tsv'));
  for (const name of ['things.tsv', 'writers.tsv', 'lists.tsv']) lists.write(name, ['another']);
  assert.throws(() => lists.settle('lists.tsv'));
  assert.deepEqual([[...lists.read('things.tsv')!], lists.read('lists.tsv')], [['another'], undefined]);
  symlinkSync(folder, join(scratch, 'another way'));
  assert.deepEqual([listsIn(join(scratch, 'another way'), 0).place(), listsIn(`${folder}/../halfway/`, 0).place()], [realpathSync(folder), realpathSync(folder)]);
});
