import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { cardsOf } from '../../../../sim/ports/both/areas/card-files.ts';
import { cardsIn, foldersOfCards, nameIn } from '../../../../src/both/areas/adapters/card-files/folder.ts';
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
contract('real', (files) => cardsIn([written(files), join(scratch, 'nowhere')], 'kestrel'));
contract('real, where they lay before,', (files) => cardsIn([join(scratch, 'nowhere'), written(files)], 'kestrel'));

type Files = Record<string, unknown> | 'shut';
const HALDEN = { area: 1, name: 'Halden', agents_on: ['this computer'] };
const STUDIO = { area: 1, name: 'Studio', kind: 'own' };
const ALL = { 'Halden.json': HALDEN, 'Studio.json': STUDIO };
/** The new folder, the old one, the areas whose cards count, and what is shut. */
const MOVES: [string, Files, Files, string[], [string, string, string][]][] = [
  ['nothing is moved yet', {}, ALL, ['Halden', 'Studio'], []],
  ['one is moved and the other is not', { 'Studio.json': STUDIO }, { 'Halden.json': HALDEN }, ['Halden', 'Studio'], []],
  ['all are copied and the old ones are still there', ALL, ALL, ['Halden', 'Studio'], []],
  ['one was changed after it was copied', ALL, { ...ALL, 'Halden.json': { ...HALDEN, read_by: ['mill'] } }, ['Studio'], [['Halden.json', 'Halden', 'not the same in both']]],
  ['one was given to another area after it was copied', ALL, { 'Studio.json': { ...STUDIO, name: 'Garden' } }, ['Halden'], [['Studio.json', 'Garden', 'not the same in both'], ['Studio.json', 'Studio', 'not the same in both']]],
  ['one is written half', { 'Halden.json': undefined }, ALL, ['Studio'], [['Halden.json', 'Halden', 'not the same in both']]],
  ['two files name one area', { 'Halden.json': HALDEN }, { 'Halden 2.json': HALDEN }, [], [['Halden 2.json', 'Halden', 'two cards for one area'], ['Halden.json', 'Halden', 'two cards for one area']]],
  ['the new folder cannot be listed', 'shut', ALL, [], [['*.json', '*', 'not readable'], ['Halden.json', 'Halden', 'not readable'], ['Studio.json', 'Studio', 'not readable']]],
  ['the old folder cannot be listed', ALL, 'shut', [], [['*.json', '*', 'not readable'], ['Halden.json', 'Halden', 'not readable'], ['Studio.json', 'Studio', 'not readable']]],
];
function amidMove(side: string, make: (now: Files, before: Files) => CardFiles) {
  for (const [what, now, before, count, shut] of MOVES) test(`${side} card-files, in two folders: ${what}`, async () => {
    const { cards, unread } = await make(now, before).read();
    const last = (path: string) => path.replace(/^.*\//, '');
    assert.deepEqual([cards.map(({ name }) => name).toSorted(), unread.map(({ file, area, why }) => [last(file), last(area), why]).toSorted((a, b) => `${a}`.localeCompare(`${b}`))], [count, shut]);
  });
}
amidMove('simulated', (now, before) => cardsOf(now, 'kestrel', undefined, {}, before));
amidMove('real', (now, before) => {
  // A file in the place of a folder cannot be listed either, whoever runs this.
  const at = (files: Files) => files === 'shut' ? join(written({ 'Areas.json': {} }), 'Areas.json') : written(files);
  return cardsIn([at(now), at(before)], 'kestrel');
});
test('real card-files: when one folder is a link to the other, they are one', async () => {
  const folder = written(ALL);
  symlinkSync(folder, join(scratch, 'link'));
  assert.equal((await cardsIn([join(scratch, 'link'), folder], 'kestrel').read()).cards.length, 2);
});
test('real card-files: a name in one of the folders or the same in both is that of the computer, and two are none', async () => {
  const named = (name?: string) => {
    const folder = mkdtempSync(join(scratch, 'named-'));
    if (name !== undefined) writeFileSync(join(folder, 'This computer.txt'), name);
    return folder;
  };
  const NAMES: [string | undefined, string | undefined, string][] = [[undefined, 'mill\n', 'mill'], ['mill', undefined, 'mill'], ['mill', 'mill\n', 'mill'], ['\n', 'mill', 'mill'], ['mill', 'finch', ''], [undefined, undefined, '']];
  for (const [now, before, name] of NAMES) assert.equal(await nameIn([named(now), named(before)]), name, `${now} and ${before}`);
  const shut = named();
  mkdirSync(join(shut, 'This computer.txt'));
  assert.equal(await nameIn([shut, named('mill')]), '');
});

test('real card-files: the person hears in which of the two folders the cards lie, or in both', async () => {
  const home = mkdtempSync(join(scratch, 'lies-'));
  const [now, before] = [join(home, '.oma/areas'), join(home, '.config/areas')];
  const lie = () => foldersOfCards([now, before], home);
  assert.deepEqual(await lie(), ['~/.oma/areas']);
  mkdirSync(before, { recursive: true });
  writeFileSync(join(before, 'Halden.json'), '{}');
  assert.deepEqual(await lie(), ['~/.config/areas']);
  mkdirSync(now, { recursive: true });
  writeFileSync(join(now, 'This computer.txt'), 'kestrel');
  assert.deepEqual(await lie(), ['~/.config/areas']);
  writeFileSync(join(now, 'Studio.json'), '{}');
  assert.deepEqual(await lie(), ['~/.oma/areas', '~/.config/areas']);
  rmSync(before, { recursive: true });
  symlinkSync(now, before);
  assert.deepEqual(await lie(), ['~/.oma/areas']);
});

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
  return { home, cards: cardsIn([written({ 'Halden.json': card }), join(scratch, 'nowhere')], 'kestrel', home) };
});

test('real card-files: a link that is no whole way, one that goes up, and links in a circle', async () => {
  const home = newHome();
  mkdirSync(join(home, 'one/two'), { recursive: true });
  symlinkSync('../../three', join(home, 'one/two/up'));
  symlinkSync('round', join(home, 'round'));
  const { namesOf } = cardsIn([home, home], 'kestrel', home);
  assert.deepEqual([(await namesOf(`${home}/one/two/up/plans`))[1], (await namesOf(`${home}/round/plans`))[1], await namesOf('returns')], [`${home}/three/plans`, `${home}/round/plans`, ['returns']]);
});
test('real card-files: no folder is no card', async () => {
  assert.deepEqual(await cardsIn([join(scratch, 'nowhere'), join(scratch, 'nowhere')], 'kestrel').read(), { cards: [], unread: [], unknown: [] });
});
test('real card-files: a folder that is a link to a disk that is away lets no card count, and is not an empty one', async () => {
  const link = join(scratch, 'away');
  symlinkSync(join(scratch, 'no disk'), link);
  const { cards, unread } = await cardsIn([written({ 'Halden.json': FILES['Halden.json'] }), link], 'kestrel').read();
  assert.deepEqual([cards, unread.map(({ file }) => file.replace(/^.*\//, '')).toSorted()], [[], ['*.json', 'Halden.json']]);
});
test('real card-files: what is no plain file is not opened', async () => {
  const folder = written({});
  mkdirSync(join(folder, 'Studio.json'));
  execFileSync('mkfifo', [join(folder, 'Pipe.json')]);
  const { unread } = await cardsIn([folder, join(scratch, 'nowhere')], 'kestrel').read();
  assert.deepEqual(unread.toSorted((a, b) => a.file.localeCompare(b.file)), [{ file: 'Pipe.json', area: 'Pipe', why: 'not readable' }, { file: 'Studio.json', area: 'Studio', why: 'not readable' }]);
});
test('real card-files: a folder that may not be listed lets no card count, and is not an empty one', async () => {
  const folder = written({ 'Halden.json': FILES['Halden.json'] });
  chmodSync(folder, 0);
  try {
    assert.deepEqual(await cardsIn([folder, join(scratch, 'nowhere')], 'kestrel').read(), { cards: [], unread: [{ file: `${folder}/*.json`, area: `${folder}/*`, why: 'not readable' }], unknown: [] });
  } finally {
    chmodSync(folder, 0o700);
  }
});
