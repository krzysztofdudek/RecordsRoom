import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
  'Returns.json.txt': { area: 1, name: 'Returns' },
  'Returns.JSON': { area: 1, name: 'Returns' },
};

function contract(side: string, make: (files: Record<string, unknown>) => CardFiles) {
  test(`${side} card-files: one that cannot be read shuts its own area, and says why`, async () => {
    const { cards, unread, unknown } = await make(FILES).read();
    assert.deepEqual(unknown, []);
    assert.deepEqual([cards.map(({ name, read_by }) => [name, read_by]), unread.toSorted((a, b) => a.file.localeCompare(b.file))], [[['Halden', ['kestrel']]], [{ file: 'Newer.json', area: 'Newer', why: 'newer form' }, { file: 'Returns.JSON', area: 'Returns.JSON', why: 'not readable' }, { file: 'Returns.json.txt', area: 'Returns.json.txt', why: 'not readable' }, { file: 'Studio.json', area: 'Studio', why: 'torn' }].toSorted((a, b) => a.file.localeCompare(b.file))]);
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

/** What a card with these folders names on this computer. `links` are folders that lead to others, where nothing stands. */
function onComputer(side: string, make: (card: unknown, links: Record<string, string>) => { home: string; cards: CardFiles }) {
  test(`${side} card-files: a folder on a card is named as it is called here, and as it is called behind each link, whether anything stands there or not`, async () => {
    const { home, cards } = make({ area: 1, name: 'Halden', workspace_folder: '~/Halden', recognise: { folders: ['~/work/returns/**', '/nowhere/plans', '~'], computers: ['this computer', 'mill'] } }, { 'work': 'big disk/work', 'big disk/work/returns': 'other disk' });
    const { shows } = (await cards.read()).cards[0]!;
    assert.deepEqual([shows?.workspace.includes(`${home}/Halden`), shows?.computers], [true, ['kestrel', 'mill']]);
    for (const one of ['work/returns', 'other disk']) assert.ok(shows?.folders.includes(`${home}/${one}`), one);
    assert.ok(shows?.folders.includes('/nowhere/plans') && shows.folders.includes(home));
    assert.deepEqual([await cards.namesOf(`${home}/work/returns/shelves`), await cards.namesOf(`${home}/work/old`)], [[`${home}/work/returns/shelves`, `${home}/big disk/work/returns/shelves`, `${home}/other disk/shelves`], [`${home}/work/old`, `${home}/big disk/work/old`]]);
  });
}
onComputer('simulated', (card, links) => ({ home: '/ada', cards: cardsOf({ 'Halden.json': card }, 'kestrel', '/ada', Object.fromEntries(Object.entries(links).map(([from, to]) => [`/ada/${from}`, `/ada/${to}`]))) }));
const newHome = () => realpathSync(mkdtempSync(join(scratch, 'home-')));
onComputer('real', (card, links) => {
  const home = newHome();
  for (const [from, to] of Object.entries(links)) {
    mkdirSync(join(home, from, '..'), { recursive: true });
    symlinkSync(join(home, to), join(home, from));
    // Only what lies above the last one is there.
    if (from === 'work') mkdirSync(join(home, to), { recursive: true });
  }
  return { home, cards: cardsIn(written({ 'Halden.json': card }), 'kestrel', home) };
});

test('real card-files: a link that is no whole way, one that goes up, and links in a circle', async () => {
  const home = newHome();
  mkdirSync(join(home, 'one/two'), { recursive: true });
  symlinkSync('../../three', join(home, 'one/two/up'));
  symlinkSync('round', join(home, 'round'));
  const { namesOf } = cardsIn(home, 'kestrel', home);
  assert.deepEqual([(await namesOf(`${home}/one/two/up/plans`))[1], (await namesOf(`${home}/round/plans`))[1], await namesOf('returns')], [`${home}/three/plans`, `${home}/round/plans`, ['returns']]);
});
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
