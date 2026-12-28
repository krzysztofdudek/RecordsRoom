import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { collectionListOf, newList } from '../../../../sim/ports/taker/collections/collection-list.ts';
import { collectionsIn } from '../../../../src/taker/collections/adapters/collection-list/file.ts';
import type { CollectionList } from '../../../../src/taker/collections/ports/collection-list.ts';

const ONE = { id: 'a1', name: 'Handbooks', area: 'Halden', folder: '/home/alice/handbooks', by: 'the person', at: '2026-12-15T08:00:00.000Z' };
const FILE = { path: 'pump.md', size: 4, changed: '2026-12-15T07:00:00.000Z', sum: 's' };

function contract(side: string, make: () => CollectionList) {
  test(`${side} collection-list: a collection is saved in the place of the one with its id`, async () => {
    const list = make();
    await list.save(ONE);
    await list.save({ ...ONE, name: 'Old handbooks' });
    assert.deepEqual(await list.all(), [{ ...ONE, name: 'Old handbooks' }]);
  });
  test(`${side} collection-list: a file keeps its text until another one comes, and both go when it is forgotten`, async () => {
    const list = make();
    await list.note(ONE, FILE, 'Grease \u201eit\u201d.');
    await list.note(ONE, { ...FILE, sent: 's' });
    assert.deepEqual([await list.files(ONE), await list.text(ONE, 'pump.md')], [[{ ...FILE, sent: 's' }], 'Grease \u201eit\u201d.']);
    await list.forget(ONE, 'pump.md');
    assert.deepEqual([await list.files(ONE), await list.text(ONE, 'pump.md')], [[], undefined]);
  });
}

contract('simulated', () => {
  const there = newList();
  return collectionListOf(() => there);
});

const scratch: string[] = [];
const lists: { close(): void }[] = [];
after(() => {
  for (const one of lists) one.close();
  for (const folder of scratch) rmSync(folder, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(tmpdir(), 'collections-'));
  scratch.push(folder);
  const list = collectionsIn(folder);
  lists.push(list);
  return list;
});
