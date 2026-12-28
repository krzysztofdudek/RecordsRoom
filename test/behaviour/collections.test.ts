import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';

const HOUR = 60 * 60;
const card = (name: string, more: object = {}) => ({ area: 1, name, agents_on: ['this computer'], ...more });
type Found = { results: { key: string; kind: string; text: { outside: string }; gone?: string }[]; lines: string[] };

async function open(cards: Record<string, unknown>) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(3 * 60);
  const file = (path: string, text?: string, left?: true) => kestrel.taker('file', path, text, left);
  return {
    world,
    file,
    types: async (...typed: string[]) => (await kestrel.types("nobody's", 'collections', ...typed)).said,
    find: async (area: string, words: string[], more: object = {}) => (await kestrel.ask(area, { words, ...more })).said as Found,
  };
}
const texts = ({ results }: Found) => results.map(({ text }) => text.outside);

test('a folder that is put in is found by its text and its names, without what holds a key, and a file that is gone says so', async () => {
  const { world, file, types, find } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/pump.md', 'Grease the pump every spring.');
  await file('/home/alice/handbooks/film.bin', 'grease\0');
  await file('/home/alice/handbooks/.env', 'TOKEN=grease');
  await file('/home/alice/handbooks/node_modules/a.js', 'grease');
  const { code, text } = await types('add', 'Handbooks', '/home/alice/handbooks') as { code: number; text: string };
  assert.equal(code, 0, text);
  assert.match(text, /2 files.*for Halden/);
  assert.match(text, /they look like keys: \.env/);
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
  const { world, file, types, find } = await open({ 'Halden.json': card('Halden') });
  await file('/home/alice/handbooks/pump.md', 'Grease the pump every spring.');
  await types('add', 'Handbooks', '/home/alice/handbooks');
  await world.pass(3 * 60);
  const before = await find('Halden', ['grease']);
  await file('/home/alice/handbooks/pump.md');
  await file('/home/alice/handbooks/pumps/spring.md', 'Grease the pump every spring.');
  await world.pass(HOUR + 3 * 60);
  const after = await find('Halden', ['grease']);
  assert.equal(after.results.at(0)!.key, before.results[0]!.key);
  assert.doesNotMatch(after.lines.join('\n'), /no longer in the folder/);
});
