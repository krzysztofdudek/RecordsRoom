import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { ask, type Whose } from '../../src/asker/asking/offers.ts';
import { openWorld } from '../../sim/world.ts';
import { ATTACHED } from '../../sim/taker.ts';
import { THREADS } from '../../sim/worlds/threads.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const AT = 'harbor.example:7400';
/** The person's own area, known by its repositories, and that of a client, known by a folder in one of them. */
const HALDEN = { area: 1, name: 'Halden', kind: 'own', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { repositories: ['git.halden.example/lena/*'] } };
const STUDIO = { area: 1, name: 'Studio', kind: 'client', agents_on: ['kestrel'], read_by: ['kestrel'], recognise: { folders: ['/work/plans/easels'] } };
const PLANS = ['https://git.halden.example/lena/plans.git'];
const at = '2026-12-15T08:30:00.000Z';
const line = (uuid: string, cwd: string) => `${JSON.stringify({ type: 'user', uuid, timestamp: at, cwd, message: { role: 'user', content: `Count the ${uuid}.` } })}\n`;
const PICTURE = 'a secret plan';
const pictureOf = (thread: string) => `${thread}-a7000000-0000-4000-8000-0000000000a1`;
const withPicture = (thread: string) => ({ attachments: [{ type: 'image', id: pictureOf(thread), name: 'oak.png', mimeType: 'image/png', sizeBytes: PICTURE.length }] });
type Cards = Record<string, unknown>;
type Taker = (does: string, ...given: unknown[]) => Promise<void>;

/** harbor keeps the archive with these cards, and kestrel, which has those, has joined. Its taker has not run yet. */
async function open(cards: Cards = { 'Halden.json': HALDEN, 'Studio.json': STUDIO }, onHarbor: Cards = { 'Halden.json': HALDEN }) {
  const world = await openWorld({ ...THREADS, computers: { harbor: { keys: ['harbor'], cards: onHarbor, at: AT }, kestrel: { keys: ['kestrel'], cards } } });
  const [harbor, kestrel] = [world.on('harbor'), world.on('kestrel')];
  const { takers } = kestrel;
  const does = kestrel.taker as unknown as Taker;
  await harbor.types("nobody's", 'computers', 'add', 'kestrel', shownBy('kestrel'));
  await kestrel.types("nobody's", 'join', 'harbor', AT, shownBy('harbor'));
  const left = await harbor.listens('kestrel');
  await does('repository', '/work/plans', PLANS);
  const t3 = (...given: unknown[]) => does('t3', ...given);
  const asks = async (thread: string) => (await kestrel.types({ conversations: [{ source: 't3', place: thread }] }, 'find', 'ramps')).said as { code: number; text: string };
  const held = (area = 'Halden') => harbor.held(area).map(({ id }) => id).filter((id) => !/^(threads|projects|runs)\//.test(id)).toSorted();
  return { world, harbor, kestrel, takers, does, t3, left, asks, held, note: () => takers.note(), minutes: (n: number) => world.pass(n * MINUTE) };
}
/** Whatever names Studio or what was said there, in any message that left. */
const ofStudio = (left: string[]) => left.filter((one) => /studio|easels|oak|secret/i.test(one)).map((one) => one.slice(0, 300));

test('of an area that the store does not know nothing leaves the computer: no word, no file, no question, no name and no folder', async () => {
  const { world, t3, does, left, asks, held, note, takers, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('project', 'easels', '/work/plans/easels', 'Easels');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await t3('thread', 'two', 'easels', 'The oak');
  await t3('file', `${ATTACHED}/${pictureOf('two')}.png`, PICTURE);
  await t3('says', 'two', 'theirs', 'The oak is secret.', withPicture('two'));
  await does('writes', 'easels/three.jsonl', line('oak', '/work/plans/easels/oak'));
  await does('start');
  const early = await asks('two');
  await minutes(3);
  const said = await asks('two');
  await world.pass(3 * HOUR);
  assert.deepEqual([held(), held('Studio'), ofStudio(left), takers.parts, takers.faults], [['messages/ours'], [], [], [], []]);
  assert.match(left.join('\n'), /Count the ramps/);
  assert.match(early.text, /Records Room has just started here/);
  assert.match(said.text, /this computer may not read the archive of Studio/);
  assert.deepEqual([note().notTaken, note().trouble.ofNoArea, note().heard], [[{ area: 'Studio', conversations: 2 }], [], 'heard']);
  // The store hears a number, and the way in to its own area stays open.
  const beat = JSON.parse(left.findLast((one) => one.startsWith('/1/beat'))!.slice(8)) as { trouble: object; areas: { area: string }[] };
  assert.deepEqual([(beat.trouble as { stays?: number }).stays, beat.areas.map(({ area }) => area)], [2, ['Halden']]);
  assert.match((await asks('one')).text, /Count the ramps/);
});

test('what several cards claim, what one may claim and what its card keeps stays as a number, and a folder that no card names is told by its name', async () => {
  const GARDEN = { area: 1, name: 'Garden', kind: 'client', agents_on: ['mill'], recognise: { folders: ['/work/garden'] } };
  const both = { ...STUDIO, recognise: { folders: ['/work/plans/easels', '/work/garden/roses'] } };
  const { t3, does, left, held, note, minutes } = await open({ 'Halden.json': HALDEN, 'Studio.json': both, 'Garden.json': GARDEN });
  await does('repository', '/work/closed', 'closed');
  for (const [id, folder] of [['two', '/work/garden/roses'], ['mills', '/work/garden/beds'], ['shut', '/work/closed'], ['free', '/work/sketches']] as const) {
    await t3('project', id, folder, `The ${id}`);
    await t3('thread', id, id, `About ${id}`);
    await t3('says', id, `word-${id}`, 'A word.');
  }
  await does('start');
  await minutes(3);
  assert.deepEqual([held(), left.filter((one) => !one.startsWith('/1/beat')), left.filter((one) => /garden|roses|closed|studio/i.test(one))], [[], [], []]);
  const { trouble } = JSON.parse(left.at(-1)!.slice(8)) as { trouble: { ofNoArea: object[]; unsure: object[]; stays: number } };
  assert.deepEqual([trouble.ofNoArea, trouble.unsure, trouble.stays], [[{ folder: '/work/sketches', conversations: 1 }], [], 3]);
  const own = note().trouble as { ofNoArea: { folder: string }[]; unsure: { folder: string }[] };
  assert.deepEqual([own.ofNoArea.map(({ folder }) => folder).toSorted(), own.unsure.map(({ folder }) => folder)], [['/work/garden/beds', '/work/garden/roses', '/work/sketches'], ['/work/closed']]);
});

test('a store that does not say what it opens gets nothing, and once it does all of it comes', async () => {
  const { t3, does, left, asks, held, note, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('hears', 'beat', { said: 'heard' }, Infinity);
  await does('start');
  await minutes(3);
  assert.deepEqual([held(), left, note().heard], [[], [], 'store-too-old']);
  assert.match((await asks('one')).text, /the archive on harbor is too old for Records Room here/);
  assert.deepEqual(left, []);
  await does('hears', 'beat', { said: 'heard' }, 0);
  await minutes(2);
  assert.deepEqual([held(), note().heard], [['messages/ours'], 'heard']);
  assert.match((await asks('one')).text, /Count the ramps/);
});

test('of an area whose card on the store has another computer bring a kind, only the other kinds come', async () => {
  const { t3, does, left, held, note, minutes } = await open(undefined, { 'Halden.json': { ...HALDEN, agents_on: ['kestrel', 'mill'], sources: [{ kind: 't3', on: 'mill' }] } });
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('writes', 'plans/two.jsonl', line('shelves', '/work/plans/hall'));
  await does('start');
  await minutes(3);
  assert.deepEqual([held(), note().notTaken, left.some((one) => one.includes('ramps'))], [['shelves'], [{ area: 'Halden', conversations: 1 }], false]);
});

test('a question goes only to a store that lets this computer read the area, also when it may bring there', async () => {
  const { t3, does, left, asks, held, minutes } = await open(undefined, { 'Halden.json': { ...HALDEN, read_by: [] } });
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The hall');
  await t3('says', 'one', 'ours', 'Measure the hall.');
  await does('start');
  await minutes(2);
  assert.match((await asks('one')).text, /this computer may not read the archive of Halden/);
  assert.deepEqual([held(), left.some((one) => one.includes('ramps'))], [['messages/ours'], false]);
});

/** What the taker knows of the conversation that asks, and what the agent reads when the question stays at home. */
const KNOWS: [string, Whose, RegExp][] = [
  ['the store has not answered since the start', { area: 'Halden' }, /Records Room has just started here/],
  ['the store does not let this computer read the area', { area: 'Halden', mayRead: false }, /this computer may not read the archive of Halden/],
  ['the store has been away since the start', { area: 'Halden', away: at }, /the archive cannot be reached since 15 December 2026, 09:30/],
  ['the store does not know the key', { area: 'Halden', refused: { said: 'no-key' } }, /key/],
  ['the store is of an older release', { area: 'Halden', refused: { said: 'store-too-old' } }, /the archive on harbor is too old/],
];
test('a question leaves the computer only once the store has said that the area may be read from there, and else the agent reads why', async () => {
  const asked: string[] = [];
  const asks = async (whose: Whose) => (await ask({
    clock: { now: () => at, later: () => () => {} }, taker: { whoseIs: async () => whose }, on: 'harbor',
    store: { ask: async ({ area }) => { asked.push(area); return { said: 'answered', answer: { lines: ['Three ramps.'] } }; } },
  }, { conversations: [{ source: 't3', place: 'one' }], zone: 'Europe/Berlin', question: { words: ['ramps'] } })).lines.join(' ');
  for (const [what, whose, reads] of KNOWS) assert.match(await asks(whose), reads, what);
  assert.deepEqual(asked, []);
  assert.deepEqual([await asks({ area: 'Halden', mayRead: true }), asked], ['Three ramps.', ['Halden']]);
});

test('a computer whose clock is off brings nothing, and still asks', async () => {
  const { t3, does, asks, held, kestrel, harbor, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await does('start');
  await minutes(2);
  await does('kill');
  await kestrel.set('2026-12-15T09:30:00.000Z');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(2);
  assert.deepEqual([held(), harbor.log], [[], []]);
  assert.match((await asks('one')).text, /^Looked at part of Halden/);
});

test('what the store does not take any more is not sent again on a new line', async () => {
  const { t3, does, left, held, harbor, takers, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('hears', 'bring', { said: 'beat-first' }, 1);
  await does('holds');
  await does('start');
  await minutes(1);
  assert.equal(takers.sent.filter((one) => one !== 'beat').length, 1);
  await harbor.card('Halden.json', { ...HALDEN, agents_on: ['mill'] });
  await does('releases');
  await minutes(3);
  assert.deepEqual([held(), left.filter((one) => /ramps/.test(one)), takers.sent.filter((one) => one !== 'beat').length], [[], [], 1]);
});

test('no part of a file goes once the store takes nothing more of its area', async () => {
  const { t3, does, held, harbor, takers, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('file', `${ATTACHED}/${pictureOf('one')}.png`, PICTURE);
  await t3('says', 'one', 'ours', 'Count the ramps.', withPicture('one'));
  await does('hears', 'file', { said: 'later' }, Infinity);
  await does('start');
  await minutes(2);
  const { length } = takers.parts;
  assert.ok(length > 0);
  await harbor.card('Halden.json', { ...HALDEN, agents_on: ['mill'] });
  await minutes(1);
  const { length: then } = takers.parts;
  await minutes(3);
  assert.deepEqual([takers.parts.length, held()], [then, []]);
  await does('hears', 'file', { said: 'later' }, 0);
  await harbor.card('Halden.json', HALDEN);
  await harbor.allows();
  await minutes(3);
  assert.deepEqual([held(), harbor.files('Halden').length], [['messages/ours'], 1]);
});

test('words of which nobody knows whether they are the client\'s do not leave the computer, not even to ask whether the store has them', async () => {
  const { t3, does, left, held, note, minutes } = await open();
  await t3('project', 'plans', '/work/plans', 'Plans');
  await t3('project', 'easels', '/work/plans/easels', 'Easels');
  await does('start');
  await minutes(1);
  await t3('not', 'busy');
  await t3('thread', 'one', 'plans', 'The ramps');
  await minutes(1);
  await t3('moves', 'one', 'easels');
  await minutes(1);
  await t3('says', 'one', 'between', 'The oak is secret.', { run: 'run-1' });
  await t3('moves', 'one', 'plans');
  await t3('not');
  await minutes(3);
  assert.deepEqual([held(), ofStudio(left), note().trouble.moved?.length], [[], [], 1]);
});

/** Where a conversation of Claude Code began, and what becomes of it. */
const BEGAN: [string, string, 'comes' | 'unsure' | 'ofNoArea'][] = [
  ['a repository on a card', '/work/plans/hall', 'comes'],
  ['a worktree beside its repository', '/copies/ramps/hall', 'comes'],
  ['a worktree that is gone, in a folder that names its repository', '/ada/git.halden.example/lena/plans/.copies/ramps', 'comes'],
  ['a worktree that is gone, whose folder says nothing', '/copies/old', 'unsure'],
  ['a repository of which nobody can tell', '/work/closed/hall', 'unsure'],
  ['a repository that no card names', '/work/roses', 'ofNoArea'],
  ['a folder in no repository', '/work/sketches', 'ofNoArea'],
];
for (const [what, folder, becomes] of BEGAN) {
  test(`a conversation that began in ${what} ${becomes === 'comes' ? 'comes' : 'stays, and the note names the folder'}`, async () => {
    const { does, held, note, left, minutes } = await open();
    await does('repository', '/copies/ramps', PLANS);
    await does('repository', '/work/closed', 'closed');
    await does('repository', '/work/roses', ['https://git.halden.example/mill/roses']);
    for (const one of ['/ada/git.halden.example/lena/plans/.copies/ramps', '/copies/old']) await does('goes', one);
    await does('writes', 'one/two.jsonl', line('shelves', folder));
    await does('start');
    await minutes(3);
    const told = (note().trouble as unknown as Record<string, unknown[]>);
    assert.deepEqual([held(), told.ofNoArea, told.unsure], becomes === 'comes' ? [['shelves'], [], []] : [[], ...['ofNoArea', 'unsure'].map((one) => one === becomes ? [{ folder, conversations: 1 }] : [])]);
    assert.equal(left.some((one) => one.includes('Count the shelves')), becomes === 'comes');
  });
}
