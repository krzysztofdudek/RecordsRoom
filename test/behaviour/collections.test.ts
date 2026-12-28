import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { scan, send, type Collection, type CollectionList, type Filed, type SourceFolders } from '../../src/taker/collections/offers.ts';

const HOUR = 60 * 60;
const card = (name: string, more: object = {}) => ({ area: 1, name, agents_on: ['this computer'], ...more });
const PASSPHRASE = ['the passphrase', 'the passphrase'];
type Found = { results: { key: string; kind: string; text: { outside: string }; gone?: string }[]; lines: string[] };

async function open(cards: Record<string, unknown>) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(3 * 60);
  const file = (path: string, text?: string, left?: true, shut?: true) => kestrel.taker('file', path, text, left, shut);
  return {
    world,
    kestrel,
    file,
    yes: async (name: string) => (await kestrel.opens(`open collections ${name}`, PASSPHRASE)).said as { code: number; shown: string[] },
    types: async (...typed: string[]) => (await kestrel.types("nobody's", 'collections', ...typed)).said,
    find: async (area: string, words: string[], more: object = {}) => (await kestrel.ask(area, { words, ...more })).said as Found,
  };
}
const texts = ({ results }: Found) => results.map(({ text }) => text.outside);

test('a folder that is put in is found by its text and its names, without what holds a key, and a file that is gone says so', async () => {
  const { world, file, types, find, yes } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/pump.md', 'Grease the pump every spring.');
  await file('/home/alice/handbooks/film.bin', 'grease\0');
  await file('/home/alice/handbooks/.env', 'TOKEN=grease');
  await file('/home/alice/handbooks/node_modules/a.js', 'grease');
  const { code, text } = await types('add', 'Handbooks', '/home/alice/handbooks') as { code: number; text: string };
  assert.equal(code, 0, text);
  assert.match(text, /2 files.*for Halden/);
  assert.match(text, /they look like keys: \.env/);
  const said = await yes('Handbooks');
  assert.equal(said.code, 0);
  await world.pass(3 * 60);
  assert.deepEqual(texts(await find('Halden', ['grease'])), ['Grease the pump every spring.']);
  assert.match((await find('Halden', ['film.bin'])).lines.join('\n'), /collection Handbooks · the file's words/);
  assert.equal((await find('Halden', ['grease'], { collection: 'Handbooks' })).results.length, 1);
  assert.equal((await find('Halden', ['grease'], { collection: 'Other' })).results.length, 0);

  assert.equal((await types('rename', 'Handbooks', 'Old handbooks') as { code: number }).code, 0);
  await file('/home/alice/handbooks/pump.md');
  await world.pass(HOUR + 3 * 60);
  const after = await find('Halden', ['grease'], { collection: 'Old handbooks' });
  assert.deepEqual(texts(after), ['Grease the pump every spring.']);
  assert.match(after.lines.join('\n'), /no longer in the folder since/);
});

test('the Workspace comes from the computer that its card names, with its later changes and without a client\u2019s folder', async () => {
  const cards = {
    'Studio.json': card('Studio', { kind: 'own', sources: [{ kind: 'workspace', on: 'this computer' }], workspace_folder: '/home/alice/notes' }),
    'Halden.json': card('Halden', { recognise: { folders: ['/home/alice/notes/halden'] } }),
  };
  const { world, file, find } = await open(cards);
  await file('/home/alice/notes/Sources/plan.md', 'The orchard opens in May.');
  await file('/home/alice/notes/halden/plan.md', 'The orchard of Halden.');
  await file('/home/alice/notes/draft.md', 'An orchard nobody keeps.', true);
  await world.pass(3 * 60);
  assert.deepEqual(texts(await find('Studio', ['orchard'])), ['The orchard opens in May.']);
  await file('/home/alice/notes/Sources/plan.md', 'The orchard opens in June.');
  await world.pass(HOUR + 3 * 60);
  assert.deepEqual(texts(await find('Studio', ['orchard'])), ['The orchard opens in June.']);
});

test('a file that moves keeps its key and is not said to be gone', async () => {
  const { world, file, types, find, yes } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/pump.md', 'Grease the pump every spring.');
  await types('add', 'Handbooks', '/home/alice/handbooks');
  await yes('Handbooks');
  await world.pass(3 * 60);
  const before = await find('Halden', ['grease']);
  await file('/home/alice/handbooks/pump.md');
  await file('/home/alice/handbooks/pumps/spring.md', 'Grease the pump every spring.');
  await world.pass(HOUR + 3 * 60);
  const after = await find('Halden', ['grease']);
  assert.deepEqual(after.results.map(({ key }) => key), [before.results[0]!.key]);
  assert.doesNotMatch(after.lines.join('\n'), /no longer in the folder/);
});

test('what an agent proposes is in only after the person\u2019s yes, and a folder of keys is never taken', async () => {
  const { world, kestrel, file, types, find, yes } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/pump.md', 'Grease the pump every spring.');
  await file('/home/alice/.aws/config', 'region');
  const asked = await kestrel.types({ conversations: [] }, 'collections', 'add', 'Handbooks', '/home/alice/handbooks');
  assert.match((asked.said as { text: string }).text, /records open collections "Handbooks"|area/);
  await types('add', 'Handbooks', '/home/alice/handbooks');
  await world.pass(HOUR);
  assert.deepEqual(texts(await find('Halden', ['grease'])), []);
  await yes('Handbooks');
  await world.pass(3 * 60);
  assert.equal(texts(await find('Halden', ['grease'])).length, 1);
  assert.match((await types('add', 'Keys', '/home/alice/.aws') as { text: string }).text, /holds keys/);
});

test('a folder inside that cannot be opened, or a folder that is empty all at once, marks nothing as gone and is told', async () => {
  const { world, kestrel, file, types, find, yes } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/sub/pump.md', 'Grease the pump every spring.');
  await file('/home/alice/handbooks/a.md', 'Another one.');
  await types('add', 'Handbooks', '/home/alice/handbooks');
  await yes('Handbooks');
  await world.pass(3 * 60);
  await file('/home/alice/handbooks/sub/pump.md', 'Grease the pump every spring.', undefined, true);
  await world.pass(HOUR + 3 * 60);
  assert.doesNotMatch((await find('Halden', ['grease'])).lines.join('\n'), /no longer in the folder/);
  assert.equal((await kestrel.troubleOf('kestrel'))?.unread, 1);
});

const collection = { id: 'a1', name: 'Handbooks', area: 'Halden', folder: '/home/alice/handbooks', by: 'the person', at: '2026-12-15T08:00:00.000Z' };
const listOf = (files: Filed[]) => {
  const saved: Collection[] = [];
  const list: CollectionList = { all: async () => [], save: async (one) => { saved.push(one); }, files: async () => files, note: async () => {}, text: async () => 'words', forget: async () => {} };
  return { list, saved };
};
const NOW = '2026-12-15T09:00:00.000Z';

test('a look that is out of time goes through the files that did not change, and is noted', async () => {
  const known = { path: 'a.md', size: 1, changed: NOW, sum: 's', sent: 's' };
  const { list, saved } = listOf([known]);
  const folders: SourceFolders = { list: async () => ({ files: [known] }), read: async () => undefined };
  await scan({ folders, list, mayLie: async () => true, now: NOW }, collection, () => true);
  assert.equal(saved[0]?.looked, NOW);
});

test('nothing that was read is sent once its folder may not go into the area', async () => {
  const { list } = listOf([{ path: 'a.md', size: 1, changed: NOW, sum: 's' }]);
  const sent: unknown[] = [];
  await send({ list, send: async (things) => { sent.push(things); return { said: 'failed' }; }, isOver: () => false, mayLie: async () => false }, collection, 10);
  assert.deepEqual(sent, []);
});
