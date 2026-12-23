import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { cardsOf } from '../../../../sim/ports/both/areas/card-files.ts';
import { cardsIn } from '../../../../src/both/areas/adapters/card-files/folder.ts';
import type { CardFiles } from '../../../../src/both/areas/ports/card-files.ts';

/** `undefined` is a file torn in the middle. */
const FILES: Record<string, unknown> = {
  'Halden.json': { area: 1, name: 'Halden', agents_on: ['this computer'] },
  'Newer.json': { area: 2, name: 'Newer' },
  'Studio.json': undefined,
  'Studio 2.json': { area: 1, name: 'Studio' },
  'This computer.txt': 'kestrel',
};

function contract(side: string, make: (files: Record<string, unknown>) => CardFiles) {
  test(`${side} card-files: one that cannot be read shuts its own area, and says why`, async () => {
    const { cards, unread, unknown } = await make(FILES).read();
    assert.deepEqual(unknown, []);
    assert.deepEqual([cards.map(({ name, read_by }) => [name, read_by]), unread.toSorted((a, b) => a.file.localeCompare(b.file))], [[['Halden', ['kestrel']]], [{ file: 'Newer.json', area: 'Newer', why: 'newer form' }, { file: 'Studio.json', area: 'Studio', why: 'torn' }]]);
  });
  test(`${side} card-files: a computer without cards has none`, async () => {
    assert.deepEqual(await make({}).read(), { cards: [], unread: [], unknown: [] });
  });
}
contract('simulated', (files) => cardsOf(files, 'kestrel'));

const scratch = mkdtempSync(join(tmpdir(), 'cards-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const written = (files: Record<string, unknown>) => {
  const folder = mkdtempSync(join(scratch, 'areas-'));
  for (const [name, card] of Object.entries(files)) writeFileSync(join(folder, name), JSON.stringify(card) ?? '{ "area": 1,');
  return folder;
};
contract('real', (files) => cardsIn(written(files), 'kestrel'));

test('real card-files: no folder is no card', async () => {
  assert.deepEqual(await cardsIn(join(scratch, 'nowhere'), 'kestrel').read(), { cards: [], unread: [], unknown: [] });
});
test('real card-files: what is no plain file is not opened', async () => {
  const folder = written({});
  mkdirSync(join(folder, 'Studio.json'));
  execFileSync('mkfifo', [join(folder, 'Pipe.json')]);
  const { unread } = await cardsIn(folder, 'kestrel').read();
  assert.deepEqual(unread.toSorted((a, b) => a.file.localeCompare(b.file)), [{ file: 'Pipe.json', area: 'Pipe', why: 'not readable' }, { file: 'Studio.json', area: 'Studio', why: 'not readable' }]);
});
test('real card-files: a folder that cannot be listed is a fault, and not an empty one', async () => {
  const folder = written({ 'Halden.json': FILES['Halden.json'] });
  chmodSync(folder, 0);
  try {
    await assert.rejects(cardsIn(folder, 'kestrel').read(), { code: 'EACCES' });
  } finally {
    chmodSync(folder, 0o700);
  }
});
