import assert from 'node:assert/strict';
import test from 'node:test';
import { shownBy } from '../../sim/computer.ts';
import { ordered, type State } from '../../src/both/answers/offers.ts';
import { ask, type Whose } from '../../src/asker/asking/offers.ts';
import { openWorld } from '../../sim/world.ts';
import { ATTACHED, RESULTS } from '../../sim/taker.ts';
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

/** harbor keeps the archive with these cards, and kestrel, which has those, has joined, or does so later. Its taker has not run yet. */
async function open(cards: Cards = { 'Halden.json': HALDEN, 'Studio.json': STUDIO }, onHarbor: Cards = { 'Halden.json': HALDEN }, isLater = false) {
  const world = await openWorld({ ...THREADS, computers: { harbor: { keys: ['harbor'], cards: onHarbor, at: AT }, kestrel: { keys: ['kestrel'], cards } } });
  const [harbor, kestrel] = [world.on('harbor'), world.on('kestrel')];
  const { takers } = kestrel;
  const does = kestrel.taker as unknown as Taker;
  await harbor.types("nobody's", 'computers', 'add', 'kestrel', shownBy('kestrel'));
  const joins = () => kestrel.types("nobody's", 'join', 'harbor', AT, shownBy('harbor'));
  if (!isLater) await joins();
  const left = await harbor.listens('kestrel');
  await does('repository', '/work/plans', PLANS);
  const t3 = (...given: unknown[]) => does('t3', ...given);
  const asks = async (thread: string) => (await kestrel.types({ conversations: [{ source: 't3', place: thread }] }, 'find', 'ramps')).said as { code: number; text: string };
  const held = (area = 'Halden') => harbor.held(area).map(({ id }) => id).filter((id) => !/^(threads|projects|runs)\//.test(id)).toSorted();
  const minutes = (n: number) => world.pass(n * MINUTE);
  /** So many minutes later. All sleep but for the last five. */
  const later = async (n: number) => {
    if (n > 5) await world.skip((n - 5) * MINUTE);
    await minutes(Math.min(n, 5));
  };
  return { world, harbor, kestrel, joins, takers, does, t3, left, asks, held, note: () => takers.note(), minutes, later };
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
  assert.deepEqual([(beat.trouble as { stays?: object }).stays, beat.areas.map(({ area }) => area)], [[{ why: 'elsewhere', conversations: 2 }], ['Halden']]);
  assert.match((await asks('one')).text, /Count the ramps/);
});

/** The store takes mail and meetings of Halden from here, the card here has mail and messages brought, and of Studio the store knows nothing. */
test('of what a tool hands over only that leaves the computer which the store lets it bring', async () => {
  const from = (...kinds: string[]) => ({ sources: kinds.map((kind) => ({ kind, on: 'kestrel' })) });
  const cards = { 'Halden.json': { ...HALDEN, ...from('mail', 'teams') }, 'Studio.json': { ...STUDIO, ...from('mail') } };
  const { does, left, held, note, minutes } = await open(cards, { 'Halden.json': { ...HALDEN, ...from('mail', 'meetings') } });
  const thing = (at: number, kind: string, area: string, words: string) => ({ at, from: 'office-account', id: `${kind}/${at}`, version: 1, kind, said: '2026-12-14T09:00:00+01:00', person: 'Ines Marchetti', in: 'chat/72', area, words });
  await does('tool', 'office', { items: [thing(1, 'mail', 'Studio', 'The oak is secret.'), thing(2, 'message', 'Halden', 'The gate stays shut.'), thing(3, 'mail', 'Halden', 'Count the ramps.'), { at: 4, from: 'office-account', id: 'meeting/4', version: 1, kind: 'meeting', begins: '2026-12-14T09:00:00+01:00', area: 'Halden', lines: [{ person: 'Tomas Reyl', words: 'Mind the gate.' }] }] });
  await does('start');
  await minutes(130);
  assert.deepEqual([held(), held('Studio'), ofStudio(left), left.filter((one) => one.includes('gate')).length], [['mail/mail/3'], [], [], 0]);
  assert.deepEqual((note().tools.office.later as { at: number; area?: string }[]).map((one) => [one.at, one.area]), [[1, 'Studio'], [2, 'Halden'], [4, 'Halden']]);
});

/** What the taker gathered under the only card there was, before the computer joined: at the end that card names less, and the client has one. */
for (const [who, hadStore] of [['no store yet', false], ['a store of its own, which took all of it in', true]] as const) {
  test(`what was gathered under a single card, with ${who}, goes to another store only as the cards of today say`, async () => {
    const { t3, does, joins, kestrel, left, held, note, minutes } = await open({ 'Halden.json': { ...HALDEN, recognise: { folders: ['/work'] } } }, undefined, true);
    await t3('project', 'plans', '/work/plans', 'Plans');
    await t3('project', 'easels', '/work/plans/easels', 'Easels');
    await t3('thread', 'one', 'plans', 'The ramps');
    await t3('says', 'one', 'ours', 'Count the ramps.');
    await t3('thread', 'two', 'easels', 'The oak');
    await t3('file', `${ATTACHED}/${pictureOf('two')}.png`, PICTURE);
    await t3('says', 'two', 'theirs', 'The oak is secret.', withPicture('two'));
    await t3('thread', 'four', 'plans', 'The hall');
    await t3('says', 'four', 'hall', 'Measure the hall.');
    await does('writes', 'easels/five.jsonl', line('oak', '/work/plans/easels/oak'));
    await does('unplugs', !hadStore);
    await does('start');
    await minutes(3);
    await t3('moves', 'four', 'easels');
    await t3('says', 'four', 'easel', 'The easel is secret.');
    await minutes(2);
    assert.deepEqual([kestrel.held('Halden').length > 0, left], [hadStore, []]);
    await does('kill');
    await kestrel.card('Halden.json', HALDEN);
    await kestrel.card('Studio.json', STUDIO);
    await joins();
    await does('unplugs', false);
    await does('start');
    await minutes(5);
    assert.deepEqual([held(), held('Studio'), ofStudio(left), note().notTaken], [['messages/hall', 'messages/ours'], [], [], [{ area: 'Studio', conversations: 3 }]]);
    await does('kill');
    await does('start');
    await t3('says', 'two', 'later', 'The oak is still secret.');
    await minutes(3);
    assert.deepEqual([held(), ofStudio(left)], [['messages/hall', 'messages/ours'], []]);
  });
}

test('what an earlier store took into one area goes on there at the new one, when the area of its folder comes there too', async () => {
  const onHarbor = { 'Halden.json': HALDEN, 'Studio.json': STUDIO };
  const { t3, does, joins, kestrel, held, note, minutes } = await open({ 'Halden.json': { ...HALDEN, recognise: { folders: ['/work'] } } }, onHarbor, true);
  await t3('project', 'easels', '/work/plans/easels', 'Easels');
  await t3('thread', 'one', 'easels', 'The oak');
  await t3('says', 'one', 'early', 'Saw the oak.');
  await does('start');
  await minutes(3);
  await does('kill');
  await kestrel.card('Halden.json', HALDEN);
  await kestrel.card('Studio.json', STUDIO);
  await joins();
  await does('start');
  await minutes(3);
  await t3('says', 'one', 'late', 'Plane the oak.');
  await t3('thread', 'two', 'easels', 'The beech');
  await t3('says', 'two', 'fresh', 'Saw the beech.');
  await minutes(2);
  assert.deepEqual([held(), held('Studio'), note().notTaken], [['messages/early', 'messages/late'], ['messages/fresh'], undefined]);
  // What this store named itself holds, also when it takes nothing of the folder's area any more.
  await kestrel.card('Studio.json', { ...STUDIO, agents_on: ['mill'] });
  await t3('says', 'one', 'last', 'Oil the oak.');
  await minutes(3);
  assert.deepEqual(held(), ['messages/early', 'messages/last', 'messages/late']);
});

test('what several cards claim, what one may claim and what its card keeps stays as a number, and so does a folder that no card names', async () => {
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
  assert.deepEqual([held(), left.filter((one) => !one.startsWith('/1/beat')), left.filter((one) => /garden|roses|closed|studio|sketches/i.test(one))], [[], [], []]);
  const { trouble } = JSON.parse(left.at(-1)!.slice(8)) as { trouble: { ofNoArea: object[]; unsure: object[]; stays: { why: string }[] } };
  assert.deepEqual([trouble.ofNoArea, trouble.unsure, trouble.stays.toSorted((a, b) => a.why < b.why ? -1 : 1)], [[], [], [{ why: 'claimed', conversations: 1 }, { why: 'elsewhere', conversations: 1 }, { why: 'no-area', conversations: 1 }, { why: 'unsure', conversations: 1 }]]);
  const { ofNoArea, claimed, notHere, unsure } = note().trouble as Record<string, { folder: string }[]>;
  assert.deepEqual([ofNoArea, claimed, notHere, unsure].map((all) => all?.map(({ folder }) => folder)), [['/work/sketches'], ['/work/garden/roses'], ['/work/garden/beds'], ['/work/closed']]);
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

/** The cards as they stand on a laptop of the person's own that also has a client's work. The store knows nothing of that one. */
const OWN = { ...HALDEN, recognise: { folders: ['/work/plans'], repositories: ['git.halden.example/lena/*'], computers: ['this computer'] } };
const CLIENT = { area: 1, name: 'Studio', kind: 'client', agents_on: ['mill'], recognise: { folders: ['/ada/.studio', '/ada/.easel-tools', '/clones/studio', '/work/plans/easels', '/work/easels'] } };
const LAPTOP: Cards = { 'Halden.json': OWN, 'Studio.json': CLIENT };
/** A picture as an agent looks at one: else it is none and goes nowhere. */
const DRAWN = `\x89PNG\r\n\x1a\n ${PICTURE}`;
const secret = (id: string, cwd: string) => line(`secret-${id}`, cwd);
type Opened = Awaited<ReturnType<typeof open>>;
/** Two projects, one of the person's own and one of the client's, and the repositories of both. */
async function laptop(cards = LAPTOP, isLater = false, onHarbor?: Cards) {
  const all = await open(cards, onHarbor, isLater);
  const { does, t3 } = all;
  await does('repository', '/clones/studio/oak', ['https://git.studio.example/oak']);
  for (const [id, folder] of [['plans', '/work/plans'], ['hall', '/work/hall'], ['easels', '/work/plans/easels']] as const) await t3('project', id, folder, id === 'easels' ? 'Secret easels' : id);
  const looksAt = (path: string, id: string, thread = 'one') => t3('entry', thread, id, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: path });
  return { ...all, looksAt };
}
const isQuiet = ({ left, held, takers }: Pick<Opened, 'left' | 'held' | 'takers'>, ids: string[], what?: string) => assert.deepEqual([held().toSorted(), held('Studio'), ofStudio(left), takers.faults], [ids.toSorted(), [], [], []], what);

test('of a worktree the place in its repository counts, and what is gone and on no card stays beside a client\'s card', async () => {
  const all = await laptop();
  const { does, minutes, note } = all;
  await does('worktree', '/copies/one', '/clones/studio/oak');
  await does('worktree', '/copies/two', '/work/plans');
  await does('goes', '/copies/three');
  const theirs = ['/copies/one/shelves', '/copies/two/easels/oak', '/copies/three', '/clones/studio/oak', '/ada/.studio/notes'];
  for (const [n, folder] of theirs.entries()) await does('writes', `theirs-${n}/${n}.jsonl`, secret(`${n}`, folder));
  for (const [id, folder] of [['worktree', '/copies/two/hall'], ['card', '/work/plans'], ['computer', '/anywhere']] as const) await does('writes', `ours-${id}/${id}.jsonl`, line(id, folder));
  await does('start');
  await minutes(4);
  isQuiet(all, ['worktree', 'card', 'computer']);
  assert.deepEqual([note().trouble.unsure, note().trouble.gone], [[], { folders: ['/copies/three'], many: 1 }]);
});

test('what was said in a repository inside one of a client\'s stays, whatever address it has, and a file from there does not go along', async () => {
  const cards = { 'Halden.json': { ...OWN, recognise: { ...OWN.recognise, folders: ['/work'] } }, 'Studio.json': { ...CLIENT, recognise: { repositories: ['git.studio.example/*'] } } };
  const all = await laptop(cards);
  const { does, t3, looksAt, minutes, harbor, note } = all;
  await does('repository', '/work/oak', ['https://git.studio.example/oak']);
  for (const [root, addresses] of [['/work/oak/tool', []], ['/work/oak/lamps', ['https://mill.example/lamps']], ['/work/oak/plans', PLANS], ['/work/plans/tool', []], ['/work/tool', []]] as const) await does('repository', root, addresses);
  await does('worktree', '/desk/copy', '/work/oak/tool');
  const theirs = ['/work/oak', '/work/oak/tool/shelves', '/work/oak/lamps', '/work/oak/plans', '/desk/copy/shelves'];
  for (const [n, folder] of theirs.entries()) await does('writes', `theirs-${n}/${n}.jsonl`, secret(`${n}`, folder));
  for (const [id, folder] of [['inner', '/work/plans/tool'], ['alone', '/work/tool/shelves']] as const) await does('writes', `ours-${id}/${id}.jsonl`, line(id, folder));
  await t3('project', 'tool', '/work/oak/tool', 'Secret tool');
  await t3('thread', 'two', 'tool', 'The secret oak');
  await t3('says', 'two', 'secret', 'The oak is secret.');
  await t3('thread', 'one', 'plans', 'The ramps');
  await does('links', '/work/plans/linked', '/work/oak/tool');
  await t3('file', '/work/plans/linked/hall.png', DRAWN);
  await looksAt('/work/plans/linked/hall.png', 'looks');
  await does('start');
  await minutes(4);
  isQuiet(all, ['inner', 'alone', 'turn_items/looks']);
  assert.deepEqual(harbor.held('Halden').find(({ id }) => id === 'turn_items/looks')?.files, [{ of: 'viewedImagePath', not: 'elsewhere' }]);
  assert.deepEqual([harbor.files('Halden').length, (note().trouble as { unsure: unknown[] }).unsure], [0, []]);
});

test('what a client\'s card names by a word stays, also in a clone inside a repository of the person\'s own and in a worktree of it', async () => {
  const all = await laptop({ 'Halden.json': HALDEN, 'Studio.json': { ...CLIENT, recognise: { words: ['timber'] } } });
  const { does, minutes, note } = all;
  for (const [root, addresses] of [['/work/plans/timber', ['https://mill.example/oak']], ['/work/plans/tool', []], ['/work/plans/lamps', ['https://mill.example/lamps']]] as const) await does('repository', root, addresses);
  for (const [root, main] of [['/copies/lathe', '/work/plans/timber'], ['/copies/timber', '/work/plans/tool'], ['/copies/tool', '/work/plans/tool']]) await does('worktree', root, main);
  for (const [n, folder] of ['/work/plans/timber', '/work/plans/timber/shelves', '/copies/lathe', '/copies/timber', '/work/plans/lamps'].entries()) await does('writes', `theirs-${n}/${n}.jsonl`, secret(`${n}`, folder));
  for (const [id, folder] of [['alone', '/work/plans/tool'], ['copy', '/copies/tool'], ['plain', '/work/plans/shelves/timber']] as const) await does('writes', `ours-${id}/${id}.jsonl`, line(id, folder));
  await does('start');
  await minutes(4);
  isQuiet(all, ['alone', 'copy', 'plain']);
  assert.deepEqual((note().trouble as { ofNoArea: unknown[] }).ofNoArea, [{ folder: '/work/plans/lamps', conversations: 1 }]);
});

test('a file that an agent chose goes only when it lies at the place of the row\'s own area, by whatever way it is named', async () => {
  const all = await laptop();
  const { does, t3, looksAt, minutes, harbor, takers } = all;
  await does('links', '/work/plans/linked', '/clones/studio/oak');
  await does('worktree', '/copies/two', '/work/plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  const theirs = ['/work/plans/easels/oak.png', '/work/plans/linked/oak.png', '/copies/two/easels/oak.png', '/ada/.studio/oak.png'];
  for (const [n, path] of theirs.entries()) {
    await t3('file', path, `${DRAWN} ${n}`);
    await looksAt(path, `theirs-${n}`);
  }
  await t3('file', '/work/plans/ramps.png', DRAWN.replace(PICTURE, 'the ramps'));
  await looksAt('/work/plans/ramps.png', 'ours');
  await does('start');
  await minutes(3);
  const saidOf = (id: string) => harbor.held('Halden').find((one) => one.id.endsWith(`/${id}`))?.files;
  assert.deepEqual(theirs.map((_, n) => saidOf(`theirs-${n}`)), theirs.map(() => [{ of: 'viewedImagePath', not: 'elsewhere' }]));
  assert.deepEqual([harbor.files('Halden').length, takers.faults], [1, []]);
  assert.ok((saidOf('ours') as { sum?: string }[])[0]!.sum);
  assert.deepEqual(takers.parts.filter(({ bytes }) => Buffer.from(bytes, 'base64').toString().includes(PICTURE)), []);
});

test('a file that was on its way when the client\'s card came does not go on, and its row goes without it', async () => {
  for (const isAmid of [false, true]) {
    const { does, t3, looksAt, minutes, harbor, kestrel, takers, note } = await laptop({ 'Halden.json': OWN });
    await t3('thread', 'one', 'plans', 'The ramps');
    await t3('file', '/work/plans/easels/oak.png', DRAWN.padEnd(1_000_000, '.'));
    await looksAt('/work/plans/easels/oak.png', 'theirs');
    if (isAmid) await does('cardAmid', 2, 'Studio.json', CLIENT);
    else await does('hears', 'file', { said: 'later' }, Infinity);
    await does('start');
    await minutes(3);
    if (!isAmid) await kestrel.card('Studio.json', CLIENT);
    const { length } = takers.parts;
    assert.ok(isAmid ? length === 2 : length > 0);
    await does('hears', 'file', { said: 'later' }, 0);
    await minutes(4);
    assert.deepEqual([takers.parts.length, harbor.files('Halden')], [length, []]);
    assert.deepEqual(harbor.held('Halden').filter(({ id }) => id.endsWith('/theirs')).map(({ files }) => files), [[{ of: 'viewedImagePath', not: 'elsewhere' }]]);
    assert.deepEqual(note().notTaken ?? [], []);
  }
});

test('once a client\'s card is taken away what waited stays, and so does what is said there later, until a card of that name says otherwise', async () => {
  const all = await laptop();
  const { world, does, t3, minutes, kestrel } = all;
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await t3('thread', 'two', 'easels', 'The oak');
  await t3('says', 'two', 'theirs', 'The oak is secret.');
  await does('goes', '/copies/three');
  await does('writes', 'three/three.jsonl', secret('three', '/copies/three'));
  await does('writes', 'four/four.jsonl', `${JSON.stringify({ type: 'user', uuid: 'secret-four', timestamp: at, message: { role: 'user', content: 'Without a folder.' } })}\n`);
  await does('start');
  await minutes(3);
  for (const wait of [1, 2, 3 * 60]) {
    await kestrel.uncard('Studio.json');
    await minutes(wait);
    isQuiet(all, ['messages/ours'], `${wait} minutes`);
    await kestrel.card('Studio.json', CLIENT);
    await minutes(3);
  }
  await kestrel.uncard('Studio.json');
  await minutes(3);
  await does('kill');
  await does('start');
  await t3('says', 'two', 'late', 'The oak is still secret.');
  await t3('thread', 'five', 'easels', 'The next oak');
  await t3('says', 'five', 'new', 'Another secret oak.');
  await world.pass(3 * HOUR);
  isQuiet(all, ['messages/ours'], 'after a start');
  assert.match((await all.asks('one')).text, /Count the ramps/);
  assert.equal((await all.asks('two')).code === 0 && ofStudio(all.left).length > 0, false);
  await kestrel.card('Studio.json', { ...CLIENT, recognise: { folders: ['/clones/studio'] } });
  await minutes(3);
  assert.deepEqual(all.held().toSorted(), ['messages/late', 'messages/new', 'messages/ours', 'messages/theirs']);
});

test('the title that a thread was given at a client\'s stays there, and another one goes', async () => {
  for (const isKept of [false, true]) {
    const all = await laptop();
    const { does, t3, minutes, harbor, note, takers } = all;
    const titles = () => harbor.held('Halden').filter(({ id }) => id.startsWith('threads/')).map(({ text }) => (JSON.parse(text) as { row: { title: string } }).row.title);
    await t3('thread', 'one', 'easels', 'The secret oak', { worktreePath: '/copies/studio' });
    await t3('says', 'one', 'theirs', 'The oak is secret.');
    if (!isKept) await does('start');
    await minutes(2);
    await t3('moves', 'one', 'plans');
    if (isKept) await does('start');
    await minutes(2);
    await t3('says', 'one', 'ours', 'Count the ramps.');
    await minutes(2);
    isQuiet(all, ['messages/ours']);
    assert.deepEqual([titles(), note().waits > 0], [[], true]);
    await does('kill');
    await does('start');
    await t3('titles', 'one', 'The ramps', { worktreePath: '/copies/studio' });
    await minutes(3);
    assert.deepEqual([titles(), ofStudio(all.left)], [[], []]);
    await t3('titles', 'one', 'The ramps of the hall', { worktreePath: null });
    await minutes(3);
    assert.deepEqual([titles(), ofStudio(all.left), takers.faults], [['The ramps of the hall'], [], []]);
  }
});

test('a folder that a link in a client\'s folder leads to stays, unless a card names where it stands', async () => {
  const all = await laptop();
  const { does, t3, minutes, note, looksAt } = all;
  await does('links', '/clones/studio/ext', '/stuff/elsewhere');
  await does('links', '/work/way', '/clones/studio/more');
  await does('links', '/clones/studio/more', '/stuff/more');
  await does('links', '/clones/studio/ours', '/work/plans/hall');
  const places = [['ext', '/clones/studio/ext'], ['way', '/work/way/shelves'], ['ours', '/clones/studio/ours'], ['stuff', '/stuff/others']] as const;
  for (const [id, folder] of places) {
    await t3('project', id, folder, id);
    await t3('thread', id, id, `About ${id}`);
    await t3('says', id, id, id === 'ext' || id === 'way' ? 'This is secret.' : 'Count the ramps.');
  }
  await t3('file', '/clones/studio/ext/hall.png', DRAWN);
  await looksAt('/clones/studio/ext/hall.png', 'looks', 'ours');
  await does('start');
  await minutes(3);
  isQuiet(all, ['messages/ours', 'messages/stuff']);
  assert.deepEqual((note().trouble as { unsure: unknown[] }).unsure, [{ folder: '/clones/studio/ext', conversations: 2 }, { folder: '/work/way/shelves', conversations: 1 }]);
});

/** What becomes of the files of the person's own thread whose folder was removed before they went. */
const REMOVED: [string, { by: 'an earlier release' | 'this one'; folder: string; more?: (does: Taker) => Promise<void>; cards?: Cards }, 'goes' | 'waits' | 'stays'][] = [
  ['a worktree of the person\'s own, noted when it was fetched', { by: 'this one', folder: '/copies/one' }, 'goes'],
  ['the client\'s folder in such a worktree, noted when it was fetched', { by: 'this one', folder: '/copies/one/easels' }, 'stays'],
  ['a folder on no card, noted when it was fetched', { by: 'this one', folder: '/desk' }, 'goes'],
  ['a worktree of which an earlier release noted nothing', { by: 'an earlier release', folder: '/copies/one' }, 'waits'],
  ['a client\'s folder of which an earlier release noted nothing', { by: 'an earlier release', folder: '/work/easels' }, 'stays'],
  ['a worktree in a place that the person\'s own card names, of which nobody noted anything', { by: 'an earlier release', folder: '/copies/one', cards: { ...LAPTOP, 'Halden.json': { ...OWN, recognise: { ...OWN.recognise, folders: ['/work/plans', '/copies'] } } } }, 'goes'],
];
for (const [what, { by, folder, cards }, becomes] of REMOVED) test(`a picture and a long file from ${what}: ${becomes === 'goes' ? 'both come in with their rows' : becomes === 'waits' ? 'their rows wait, and come in whole once a card names the place' : 'the rows say that they lie elsewhere'}`, async () => {
  const { does, t3, looksAt, minutes, harbor, takers, note, left, kestrel } = await laptop(cards);
  // As on a computer that gathers before it has any archive.
  await does('unplugs', true);
  await does('worktree', '/copies/one', '/work/plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  const long = Array.from({ length: 2000 }, (_, n) => `Ramp ${n} is counted.`).join('\n');
  const change = `--- /dev/null\n+++ b/ramps.md\n@@ -0,0 +1,2000 @@\n${long.split('\n').map((one) => `+${one}`).join('\n').slice(0, 30_000)}\n… output truncated for transport`;
  await t3('file', `${folder}/hall.png`, DRAWN);
  await t3('file', `${folder}/ramps.md`, long);
  await looksAt(`${folder}/hall.png`, 'looks');
  await t3('entry', 'one', 'writes', 'file_change', { fileName: `${folder}/ramps.md`, operation: 'create', diffStr: change });
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(2);
  await does('kill');
  if (by === 'an earlier release') await does('notesNoLay');
  await does('goes', folder);
  if (folder !== '/copies/one') await does('goes', '/copies/one');
  await does('unplugs', false);
  await does('start');
  await minutes(4);
  const saidOf = (id: string) => (harbor.held('Halden').find((one) => one.id === `turn_items/${id}`)?.files as { not?: string; sum?: string }[] | undefined)?.map((one) => one.not ?? 'here')[0];
  const [both, files] = [() => [saidOf('looks'), saidOf('writes')], () => harbor.files('Halden').length];
  const doubt = () => (JSON.parse(left.findLast((one) => one.startsWith('/1/beat'))!.slice(8)) as { trouble: { stays?: object[] }; areas: { inDoubt?: true; waits: number }[] });
  const HERE = ['here', 'here'];
  if (becomes === 'goes') assert.deepEqual([both(), files(), note().waits, note().trouble.unsure], [HERE, 2, 0, []]);
  if (becomes === 'stays') assert.deepEqual([both(), files(), note().waits], [['elsewhere', 'elsewhere'], 0, 0]);
  if (becomes === 'waits') {
    assert.deepEqual([both(), files(), note().waits > 0, note().trouble.unsure, note().trouble.gone], [[undefined, undefined], 0, true, [], { folders: [folder], many: 1 }]);
    assert.deepEqual([doubt().trouble.stays, doubt().areas.map(({ inDoubt, waits }) => [inDoubt, waits])], [[{ why: 'gone', conversations: 1 }], [[true, 0]]]);
    // Beside a card that breaks off nobody knows what it names.
    await kestrel.tear('Rest.json');
    await minutes(3);
    assert.deepEqual([note().trouble.unsure, note().trouble.gone, doubt().trouble.stays], [[{ folder, conversations: 1 }], undefined, [{ why: 'unsure', conversations: 1 }]]);
    await kestrel.uncard('Rest.json');
    await minutes(3 * 60);
    await does('kill');
    await does('start');
    await minutes(3);
    assert.deepEqual([both(), takers.parts], [[undefined, undefined], []]);
    await kestrel.card('Halden.json', { ...OWN, recognise: { ...OWN.recognise, folders: ['/work/plans', '/copies'] } });
    await minutes(5);
    assert.deepEqual([both(), files(), note().waits, note().trouble.unsure, doubt().trouble.stays, doubt().areas[0]!.inDoubt], [HERE, 2, 0, [], undefined, undefined]);
  }
  assert.deepEqual([harbor.held('Halden').some(({ id }) => id === 'messages/ours'), takers.faults], [true, []]);
});

test('what an earlier release fetched is noted at the first start, so it goes also when its folder is removed later', async () => {
  const { does, t3, looksAt, minutes, harbor, takers } = await laptop();
  await does('unplugs', true);
  await does('repository', '/work/plans', ['https://ada:key@git.halden.example/lena/plans.git']);
  await does('worktree', '/copies/one', '/work/plans');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('file', '/copies/one/hall.png', DRAWN);
  await looksAt('/copies/one/hall.png', 'looks');
  await does('start');
  await minutes(2);
  await does('kill');
  await does('notesNoLay');
  await does('start');
  await minutes(2);
  await does('goes', '/copies/one');
  // Git may keep a key in an address, and nobody else does.
  assert.match(JSON.stringify(takers.copies()), /git\.halden\.example\/lena\/plans/);
  assert.doesNotMatch(JSON.stringify(takers.copies()), /ada:key/);
  await does('unplugs', false);
  await minutes(4);
  assert.deepEqual([harbor.files('Halden').length, takers.faults], [1, []]);
});

test('a file in a repository of which nobody can tell waits for a card, and one beside it whose folder is gone changes nothing in that', async () => {
  const { does, t3, looksAt, minutes, note } = await laptop();
  await does('unplugs', true);
  await does('repository', '/shut', 'closed');
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('file', '/shut/hall.png', DRAWN);
  await looksAt('/shut/hall.png', 'looks');
  await t3('file', '/lost/hall.png', DRAWN);
  await looksAt('/lost/hall.png', 'looked');
  await does('start');
  await minutes(2);
  await does('kill');
  await does('notesNoLay');
  await does('goes', '/lost');
  await does('unplugs', false);
  await does('start');
  await minutes(4);
  const { unsure, gone, stays } = note().trouble;
  assert.deepEqual([unsure, gone, stays], [[{ folder: '/shut', conversations: 1 }], { folders: ['/lost'], many: 1 }, [{ why: 'unsure', conversations: 1 }]]);
});

test('a file at a place that two cards of the person\'s own name waits, for it is lost to neither', async () => {
  const both = (one: typeof OWN) => ({ ...one, recognise: { ...one.recognise, folders: [...one.recognise.folders, '/desk'] } });
  const { does, t3, looksAt, minutes, harbor, note } = await laptop({ ...LAPTOP, 'Halden.json': both(OWN), 'Garden.json': { ...both({ ...OWN, recognise: { folders: [], repositories: [], computers: [] } }), name: 'Garden' } });
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('file', '/desk/hall.png', DRAWN);
  await looksAt('/desk/hall.png', 'looks');
  await does('start');
  await minutes(4);
  const waits = () => assert.deepEqual([harbor.held('Halden').some(({ id }) => id === 'turn_items/looks'), note().trouble.unsure, note().trouble.gone], [false, [{ folder: '/desk', conversations: 1 }], undefined]);
  waits();
  // Where it lay was noted, so it is still the cards that claim it.
  await does('goes', '/desk');
  await minutes(2);
  waits();
});

test('threads of T3 are judged by their project, whatever became of the worktrees in which they ran', async () => {
  const all = await laptop({ ...LAPTOP, 'Halden.json': { ...OWN, recognise: { ...OWN.recognise, folders: ['/work/plans', '/work/bare', '/copies'] } } });
  const { does, t3, minutes, harbor, note } = all;
  // A repository of the person's own that knows itself by no address, and folders that hold what a program printed.
  await does('repository', '/work/bare', []);
  await t3('project', 'bare', '/work/bare', 'Bare');
  const threads = [['plans', 'plans'], ['bare', 'bare'], ['theirs', 'easels']] as const;
  for (const [id, project] of threads) {
    await does('worktree', `/copies/${id}`, project === 'easels' ? '/clones/studio/oak' : `/work/${project}`);
    const native = `5c1e0000-0000-4000-8000-00000000000${threads.findIndex((one) => one[0] === id)}`;
    await t3('thread', id, project, id === 'theirs' ? 'The secret oak' : `About ${id}`, { worktreePath: `/copies/${id}` });
    await t3('session', id, `claude-${id}`, native);
    await t3('says', id, `word-${id}`, id === 'theirs' ? 'The oak is secret.' : 'Count the ramps.');
    const rest = `${RESULTS}/-copies-${id}/${native}/tool-results/rest.txt`;
    await t3('file', rest, id === 'theirs' ? PICTURE.repeat(3000) : `Ramp after ramp of ${id}.\n`.repeat(3000));
    await t3('entry', id, `runs-${id}`, 'command_execution', { input: 'count', output: 'Ramp.'.repeat(6000), savedOutputPath: rest });
    await does('goes', `/copies/${id}`);
  }
  await does('writes', 'bare/bare.jsonl', line('bare', '/work/bare/shelves'));
  await does('start');
  await minutes(4);
  isQuiet(all, ['bare', 'messages/word-bare', 'messages/word-plans', 'provider_threads/claude-bare', 'provider_threads/claude-plans', 'turn_items/runs-bare', 'turn_items/runs-plans']);
  assert.deepEqual([harbor.files('Halden').length, all.takers.parts.some(({ bytes }) => Buffer.from(bytes, 'base64').toString().includes(PICTURE)), note().trouble.unsure], [2, false, []]);
});

test('while T3 cannot be read no question of its threads leaves, for one may have gone to a client\'s project', async () => {
  for (const not of ['busy', 'changed', 'unreadable', 'missing']) {
    const all = await laptop();
    const { does, t3, minutes, later, asks, left } = all;
    await t3('thread', 'one', 'plans', 'The ramps');
    await t3('says', 'one', 'ours', 'Count the ramps.');
    await does('start');
    await minutes(3);
    assert.match((await asks('one')).text, /Count the ramps/);
    const { length } = left.filter((one) => one.startsWith('/1/ask'));
    assert.equal(length, 1);
    await t3('not', not);
    await t3('moves', 'one', 'easels');
    for (const wait of [0, 1, 120]) {
      await later(wait);
      assert.doesNotMatch((await asks('one')).text, /Count the ramps/, not);
    }
    assert.equal(left.filter((one) => one.startsWith('/1/ask')).length, length, not);
    await t3('not');
    await minutes(3);
    assert.doesNotMatch((await asks('one')).text, /Count the ramps/, not);
    // The client's card is taken away, and the one that is left names all of this computer.
    await all.kestrel.uncard('Studio.json');
    await minutes(3);
    await t3('not', not);
    for (const wait of [0, 1, 120]) {
      await later(wait);
      assert.doesNotMatch((await asks('one')).text, /Count the ramps/, not);
    }
    assert.equal(left.filter((one) => one.startsWith('/1/ask')).length, length, not);
  }
});

test('while T3 cannot be read and a client\'s card is torn no question leaves, for the thread may have gone to that client\'s project', async () => {
  const all = await laptop({ 'Halden.json': OWN });
  const { does, t3, minutes, later, asks, left } = all;
  await t3('thread', 'one', 'plans', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(3);
  await t3('not', 'busy');
  // One card that was the only one all along: all of this computer is its.
  assert.match((await asks('one')).text, /Count the ramps/);
  const { length } = left.filter((one) => one.startsWith('/1/ask'));
  await t3('moves', 'one', 'easels');
  await all.kestrel.tear('Studio.json');
  for (const wait of [0, 1, 120]) {
    await later(wait);
    assert.doesNotMatch((await asks('one')).text, /Count the ramps/);
  }
  assert.equal(left.filter((one) => one.startsWith('/1/ask')).length, length);
});

test('while T3 cannot be read a thread that harbor has in another area asks nothing under the only card that is left', async () => {
  const BELL = { ...HALDEN, name: 'Bell', recognise: { folders: ['/work/hall'] } };
  // The last one goes back there while nobody can read T3, so its newest copy is not the one of the area where it is.
  for (const way of [['hall'], ['plans', 'hall'], ['hall', 'plans']]) {
    const all = await laptop({ 'Halden.json': OWN, 'Bell.json': BELL }, false, { 'Halden.json': HALDEN, 'Bell.json': BELL });
    const { does, t3, minutes, asks, left } = all;
    await does('start');
    await t3('thread', 'one', way[0], 'The bell');
    await t3('thread', 'two', 'plans', 'The ramps');
    await t3('says', 'two', 'ours', 'Count the ramps.');
    for (const [n, project] of way.entries()) {
      if (n) await t3('moves', 'one', project);
      await minutes(1);
      await t3('says', 'one', `word-${n}`, 'Hang the bell.');
      await minutes(3);
    }
    await all.kestrel.uncard('Bell.json');
    await t3('not', 'busy');
    await t3('moves', 'one', 'hall');
    await minutes(3);
    const { length } = left.filter((one) => one.startsWith('/1/ask'));
    assert.match((await asks('one')).text, /T3 on this computer cannot be read/, way.join());
    assert.equal(left.filter((one) => one.startsWith('/1/ask')).length, length, way.join());
    // One that harbor has in the area of that card, or does not have, asks on.
    assert.match((await asks('two')).text, /Count the ramps/, way.join());
  }
});

test('before there is any card the store hears how many conversations stay, and not where', async () => {
  const all = await laptop({});
  const { does, t3, left, minutes, note } = all;
  await t3('thread', 'one', 'easels', 'The oak');
  await t3('says', 'one', 'theirs', 'The oak is secret.');
  await t3('thread', 'two', 'plans', 'The ramps');
  await t3('says', 'two', 'ours', 'Count the ramps.');
  await does('start');
  await minutes(4);
  isQuiet(all, []);
  assert.deepEqual([left.filter((one) => /plans|ramps/.test(one)), left.filter((one) => !one.startsWith('/1/beat'))], [[], []]);
  assert.deepEqual((JSON.parse(left.at(-1)!.slice(8)) as { trouble: { stays: object } }).trouble.stays, [{ why: 'no-area', conversations: 2 }]);
  assert.deepEqual((note().trouble.ofNoArea as { folder: string }[]).map(({ folder }) => folder).toSorted(), ['/work/plans', '/work/plans/easels']);
});

test('the state says of each computer how many conversations stay there and why, and names neither a folder nor an area', async () => {
  const all = await laptop({ ...LAPTOP, 'Garden.json': { area: 1, name: 'Garden', kind: 'client', agents_on: ['mill'], recognise: { folders: ['/work/easels/roses', '/work/beds'] } } });
  const { does, t3, minutes, harbor, kestrel, note } = all;
  /** What stands between the computers and the copies. */
  const state = async () => {
    const { shown } = (await harbor.opens('open', ['the passphrase', 'the passphrase'])).said as { shown: string[] };
    const [from, to] = [shown.findIndex((one) => one.startsWith('COMPUTERS')), shown.indexOf('COPIES')];
    return shown.slice(from, to).filter((one) => !one.startsWith('  harbor'));
  };
  const [HEAD, KESTREL] = ['COMPUTERS   works for   last word', /^  kestrel +Halden +today, 09:\d\d$/];
  await does('start');
  await minutes(2);
  const [head, kestrels, ...none] = await state();
  assert.match(kestrels!, KESTREL);
  assert.deepEqual([head, none], [HEAD, ['']]);
  const says = (id: string, folder?: string) => does('writes', `${id}/${id}.jsonl`, folder === undefined ? `${JSON.stringify({ type: 'user', uuid: `secret-${id}`, timestamp: at, message: { role: 'user', content: 'Without a folder.' } })}\n` : secret(id, folder));
  for (let n = 0; n < 12; n++) await says(`theirs-${n}`, n < 11 ? `/work/easels/${n}` : '/work/beds');
  await says('both', '/work/easels/roses');
  await does('goes', '/copies/three');
  for (const id of ['one', 'two']) await says(id, '/copies/three');
  await says('none');
  await minutes(3);
  const block = (...lines: string[]) => ['', 'STAYS THERE', ...lines, ''];
  const FIRST = '  kestrel   12 conversations   of areas that do not come here, as the cards say';
  const LAST = '             1 conversation    without a folder, so nobody knows whose it is';
  assert.deepEqual((await state()).slice(2), block(
    FIRST,
    '             1 conversation    two cards claim its folder',
    '             2 conversations   their folders are gone, so nobody can tell whose they are',
    LAST,
    '  Which folders these are, kestrel says itself, for all but the first line. Type there: records open waiting',
  ));
  assert.deepEqual([note().trouble.unsure, note().trouble.gone, all.left.filter((one) => one.includes('copies'))], [[], { folders: ['/copies/three'], many: 1 }, []]);
  // A card that breaks off may name any of these folders.
  await kestrel.tear('Rest.json');
  await minutes(3);
  assert.deepEqual((await state()).slice(2, 5), ['', 'STAYS THERE', '  kestrel   15 conversations   a card there may claim them, and nobody can tell']);
  isQuiet(all, []);
});

/** The words of the design for each reason, of one conversation and of several. */
const STAYING: [NonNullable<State['computers'][number]['stays']>[number]['why'], string, string][] = [
  ['elsewhere', 'of areas that do not come here, as the cards say', 'of areas that do not come here, as the cards say'],
  ['claimed', 'two cards claim its folder', 'two cards claim their folder'],
  ['unsure', 'a card there may claim it, and nobody can tell', 'a card there may claim them, and nobody can tell'],
  ['gone', 'its folder is gone, so nobody can tell whose it is', 'their folders are gone, so nobody can tell whose they are'],
  ['no-area', 'no card names its folder', 'no card names their folder'],
  ['moved', 'went from one area to another, and nobody can tell what was said in which', 'went from one area to another, and nobody can tell what was said in which'],
  ['no-folder', 'without a folder, so nobody knows whose it is', 'without a folder, so nobody knows whose they are'],
  ['for-good', 'for good, by your word', 'for good, by your word'],
];
test('each reason for which conversations stay has a line of its own, in one order, whatever the computer said first', () => {
  const saying = (computers: State['computers']) => ordered({ ordered: 'state', on: 'harbor', computers }, at, 'Europe/Berlin').lines.slice(3 + computers.length);
  const TYPES = 'Type there: records open waiting';
  const of = (conversations: number) => STAYING.map(([why]) => ({ why, conversations })).toReversed();
  assert.deepEqual(saying([{ name: 'harbor', areas: ['Halden'], at }]), []);
  assert.deepEqual(saying([{ name: 'kestrel', areas: ['Halden'], at, stays: of(1) }]), ['', 'STAYS THERE', ...STAYING.map(([, one], n) => `  ${n ? '       ' : 'kestrel'}   1 conversation   ${one}`), `  Which folders these are, kestrel says itself, for all but the first line. ${TYPES}`]);
  assert.deepEqual(saying([{ name: 'kestrel', areas: ['Halden'], at, stays: of(1200) }, { name: 'mill', areas: [], stays: [{ why: 'no-area', conversations: 3 }] }]), ['', 'STAYS THERE', ...STAYING.map(([, , more], n) => `  ${n ? '       ' : 'kestrel'}   1,200 conversations   ${more}`), '  mill          3 conversations   no card names their folder', `  Which folders these are, kestrel says itself, for all but the first line. ${TYPES}`, `  Which folders these are, mill says itself. ${TYPES}`]);
  const last = (...all: (typeof STAYING)[number][0][]) => saying([{ name: 'kestrel', areas: ['Halden'], at, stays: all.map((why) => ({ why, conversations: 1 })) }]).slice(2 + all.length);
  // Nothing is asked of the person for the first, and nobody can settle the second yet.
  assert.deepEqual([last('elsewhere'), last('moved')], [[], ['  Which folders these are, kestrel says itself. Type there: records check']]);
  for (const why of ['no-folder', 'for-good'] as const) assert.deepEqual(last(why), [`  Which folders these are, kestrel says itself. ${TYPES}`]);
});

test('while a repository of the person\'s own waits in a client\'s folder, no beat says that nothing is in doubt', async () => {
  const { does, t3, left, minutes, held } = await laptop();
  const doubt = () => (JSON.parse(left.findLast((one) => one.startsWith('/1/beat'))!.slice(8)) as { areas: { inDoubt?: true }[] }).areas.map(({ inDoubt }) => inDoubt);
  await does('start');
  await minutes(3);
  assert.deepEqual(doubt(), [undefined]);
  await does('repository', '/clones/studio/mine', PLANS);
  await t3('project', 'mine', '/clones/studio/mine', 'Mine');
  await t3('thread', 'one', 'mine', 'The ramps');
  await t3('says', 'one', 'ours', 'Count the ramps.');
  await minutes(3);
  assert.deepEqual([doubt(), held(), left.some((one) => /mine|ramps/i.test(one))], [[true], [], false]);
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
const BEGAN: [string, string, 'comes' | 'unsure' | 'gone' | 'ofNoArea'][] = [
  ['a repository on a card', '/work/plans/hall', 'comes'],
  ['a worktree beside its repository', '/copies/ramps/hall', 'comes'],
  ['a worktree that is gone, in a folder that names its repository', '/ada/git.halden.example/lena/plans/.copies/ramps', 'comes'],
  ['a worktree that is gone, whose folder says nothing', '/copies/old', 'gone'],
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
    assert.deepEqual([held(), told.ofNoArea, told.unsure, told.gone], [becomes === 'comes' ? ['shelves'] : [], ...['ofNoArea', 'unsure'].map((one) => one === becomes ? [{ folder, conversations: 1 }] : []), becomes === 'gone' ? { folders: [folder], many: 1 } : undefined]);
    assert.equal(left.some((one) => one.includes('Count the shelves')), becomes === 'comes');
  });
}
