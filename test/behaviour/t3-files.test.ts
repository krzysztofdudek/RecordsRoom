import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACHED, RESULTS, deathsAt } from '../../sim/taker.ts';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';
import type { FileOf } from '../../src/both/line/offers.ts';
import { sumOf as sumOfBytes } from '../../src/taker/bringing/offers.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
/** So much goes in one message. */
const PIECE = 384 * 1024;
const sumOf = (text: string) => sumOfBytes(Buffer.from(text, 'latin1'));
const brought = (of: string, text: string) => ({ of, sum: sumOf(text), size: text.length });

const PLAN = '/work/returns/plan.png';
/** What Claude Code calls the conversation that it keeps for the thread `one`, and for `two`. */
const [ITS, OTHERS] = ['5c1e0000-0000-4000-8000-000000000001', '5c1e0000-0000-4000-8000-000000000002'];
const restIn = (conversation: string) => `${RESULTS}/returns/${conversation}/tool-results/rest.txt`;
const REST = restIn(ITS);
const NOTES = '/work/returns/notes.md';
/** As T3 calls what was attached in these two. */
const [MINE, NOT_MINE] = ['one-a7000000-0000-4000-8000-0000000000a1', 'two-a7000000-0000-4000-8000-0000000000b1'];
const PICTURE = '\x89PNG\r\n\x1a\n The plan of the hall.';
const RESULT = 'Shelf after shelf.\n'.repeat(3000);
const CUT = '\n… output truncated for transport';
const WRITTEN = Array.from({ length: 2000 }, (_, n) => `Shelf ${n} is counted.`).join('\n');
/** The change that made a file anew, as far as T3 keeps it. */
const changeTo = (text: string, hunk = '@@ -0,0 +1,2000 @@') => `--- /dev/null\n+++ b/notes.md\n${hunk}\n${text.split('\n').map((line) => `+${line}`).join('\n').slice(0, 30_000)}${CUT}`;
const looksAt = (path = PLAN, id = 'looks', thread = 'one') => ['entry', thread, id, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: path }];
const runs = (more: object = { savedOutputPath: REST }, id = 'runs') => ['entry', 'one', id, 'command_execution', { input: 'count', output: RESULT.slice(0, 30_000), ...more }];
const writes = (diff = changeTo(WRITTEN), path = NOTES) => ['entry', 'one', 'writes', 'file_change', { fileName: path, operation: 'create', diffStr: diff }];
const gives = (id = MINE, name = 'plan.png', size = PICTURE.length) => ['says', 'one', 'gives', 'Here is the plan.', { attachments: [{ type: 'image', id, name, mimeType: 'image/png', sizeBytes: size }] }];

/** The same given in the question box of an agent. */
const answers = (...given: Record<string, unknown>[]) => ['entry', 'one', 'box', 'user_input_request', { requestId: 'ask', questions: [{ id: 'which', question: 'Which plan?' }], questionAnswer: { answers: { which: 'This one.' }, attachmentsByQuestionId: Object.fromEntries(given.map((one, n) => [`q${n}`, [one]])) } }];
const picture = (id = MINE, size = PICTURE.length) => ({ type: 'image', id, name: 'plan.png', mimeType: 'image/png', sizeBytes: size });

type Act = unknown[];
/** Kestrel with a thread in Halden and one in Studio. The taker has run for two minutes, so all of it is in the store, and then this happens at once. */
async function open(...first: Act[]) {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const { takers } = kestrel;
  const t3 = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  const does = async (...acts: Act[]) => { for (const act of acts) await t3('t3', ...act); };
  await does(...PROJECTS.map((one) => ['project', ...one]), ['thread', 'one', 'returns', 'The pilot'], ['thread', 'two', 'studio', 'The film'], ['session', 'one', 'claude-1', ITS], ['session', 'two', 'claude-2', OTHERS]);
  await kestrel.taker('start');
  const minutes = (n = 1) => world.pass(n * MINUTE);
  await minutes(2);
  await does(...first);
  const rowOf = (id: string, area = 'Halden') => kestrel.held(area).filter((one) => one.id.endsWith(`/${id}`)).at(-1);
  /** What the newest text of a row says of its files, once it is in the store. */
  const said = (id: string, area?: string) => rowOf(id, area)?.files as FileOf[] | undefined;
  return { world, kestrel, takers, taker: kestrel.taker, does, minutes, rowOf, said, files: (area = 'Halden') => kestrel.files(area).toSorted() };
}
const ALL = [['file', REST, RESULT], ['file', NOTES, WRITTEN], ['file', PLAN, PICTURE], ['file', `${ATTACHED}/${MINE}.png`, `${PICTURE} Mine.`], runs(), writes(), looksAt(), gives(MINE, 'plan.png', PICTURE.length + 6)];

test('the rest of a long result, a long written file, a picture that was looked at and one that was attached come in with their row, within the minute', async () => {
  const { minutes, said, files, takers } = await open(...ALL);
  await minutes();
  assert.deepEqual([said('runs'), said('writes'), said('looks'), said('gives')], [[brought('savedOutputPath', RESULT)], [brought('fileName', WRITTEN)], [brought('viewedImagePath', PICTURE)], [brought(MINE, `${PICTURE} Mine.`)]]);
  assert.deepEqual(files(), [RESULT, WRITTEN, PICTURE, `${PICTURE} Mine.`].map(sumOf).toSorted());
  assert.deepEqual([takers.note().waits, takers.faults], [0, []]);
});

test('the same file under two names and in two rows is sent once and stands once, and in another area it stands too', async () => {
  const { minutes, said, files, takers } = await open(...[PLAN, '/work/returns/again.png', '/work/studio/plan.png'].map((one) => ['file', one, PICTURE]), looksAt(), looksAt('/work/returns/again.png', 'more'), looksAt('/work/studio/plan.png', 'film', 'two'));
  await minutes();
  const its = [brought('viewedImagePath', PICTURE)];
  assert.deepEqual([said('looks'), said('more'), said('film', 'Studio'), files(), files('Studio')], [its, its, its, [sumOf(PICTURE)], [sumOf(PICTURE)]]);
  assert.equal(takers.parts.filter(({ bytes }) => bytes).length, 2);
});

const LONG = PICTURE + 'x'.repeat(3 * PIECE);
test('when the line breaks in the middle of a file, the row is not here before all of the file is, and nothing goes twice', async () => {
  const { minutes, rowOf, said, files, takers, taker } = await open(['file', PLAN, LONG], looksAt());
  await taker('hears', 'file', { said: 'away' }, 1, `${PIECE}`);
  await minutes();
  assert.deepEqual([rowOf('looks'), files(), takers.note().waits > LONG.length], [undefined, [], true]);
  await minutes();
  assert.deepEqual([said('looks'), files(), takers.note().waits], [[brought('viewedImagePath', LONG)], [sumOf(LONG)], 0]);
  const went = takers.parts.filter(({ bytes }) => bytes).map(({ from }) => from);
  assert.deepEqual(went, [0, PIECE, PIECE, 2 * PIECE, 3 * PIECE]);
});

test('words go before files, and a file that the store cannot take holds up nothing but its row, which goes again within the hour', async () => {
  const { minutes, rowOf, said, does, takers, taker, world } = await open(['file', PLAN, PICTURE], looksAt());
  await taker('hears', 'file', { said: 'failed' });
  await does(['says', 'two', 'films', 'Film the hall.']);
  await minutes();
  assert.deepEqual([rowOf('looks'), rowOf('films', 'Studio') !== undefined], [undefined, true]);
  await does(['says', 'one', 'asks', 'When does it start?']);
  await minutes();
  assert.ok(rowOf('asks'));
  await world.pass(HOUR);
  assert.deepEqual([said('looks'), takers.faults], [[brought('viewedImagePath', PICTURE)], []]);
});

test('a picture that was written anew after the agent looked at it is told as gone, and the new one does not come in for it', async () => {
  const { minutes, said, files, does } = await open(['file', PLAN, PICTURE], looksAt());
  await does(['file', PLAN, `${PICTURE} Another one.`, { changed: '2026-12-15T08:32:00.001Z' }]);
  await minutes();
  assert.deepEqual([said('looks'), files()], [[{ of: 'viewedImagePath', not: 'gone' }], []]);
});

test('a picture that is written anew while it is read is told as gone, and nothing of it stays with the taker', async () => {
  const { minutes, said, files, taker, takers, does } = await open(['file', PLAN, LONG], looksAt());
  await taker('during', 4, 'file', PLAN, `${LONG.slice(0, -1)}y`, { changed: '2026-12-15T09:00:00.000Z' });
  await minutes();
  await does(['file', PLAN]);
  assert.deepEqual([said('looks'), files(), takers.note().waits], [[{ of: 'viewedImagePath', not: 'gone' }], [], 0]);
});

test('a file that is another one behind its first piece is told as gone, also when it is as long and as old, and nothing of the two comes in', async () => {
  const { minutes, said, files, taker, takers } = await open(['file', PLAN, LONG], looksAt());
  await taker('during', 2, 'file', PLAN, `${LONG.slice(0, -1)}y`, { changed: '2026-12-01T09:00:00.000Z' });
  await minutes();
  assert.deepEqual([said('looks'), files(), takers.parts, takers.note().waits], [[{ of: 'viewedImagePath', not: 'gone' }], [], [], 0]);
});

test('a drawing with thousands of comments before it comes in, and a text of nothing but comments is none and holds up nobody', async () => {
  const COMMENTS = '<!-- a shelf -->\n'.repeat(20_000);
  const DRAWING = `${COMMENTS}<svg></svg>`;
  const { minutes, said, rowOf, takers } = await open(['file', PLAN, DRAWING], ['file', '/work/returns/more.svg', COMMENTS], looksAt(), looksAt('/work/returns/more.svg', 'more'), ['says', 'two', 'films', 'Film the hall.']);
  await minutes();
  assert.deepEqual([said('looks'), said('more'), takers.faults], [[brought('viewedImagePath', DRAWING)], [{ of: 'viewedImagePath', not: 'elsewhere' }], []]);
  assert.ok(rowOf('films', 'Studio'));
});

test('a message comes in though the id of what was attached holds half a sign, or is cut in the middle of one', async () => {
  const { minutes, rowOf, takers } = await open(gives('one-\ud83d'), ['says', 'one', 'more', 'And this.', { attachments: [{ type: 'image', id: `${'x'.repeat(199)}\u{1f4e6}`, name: 'plan.png', sizeBytes: 3 }] }]);
  await minutes();
  assert.deepEqual([rowOf('gives')?.files, rowOf('more')?.files, takers.faults], [[{ of: 'one-\ufffd', not: 'elsewhere' }], [{ of: `${'x'.repeat(199)}\ufffd`, not: 'elsewhere' }], []]);
});

const TOKEN = `ghp_${'a1B2'.repeat(9)}`;
const SECRET = '-----BEGIN OPENSSH PRIVATE KEY-----\nabc';
const NOT_FETCHED: [string, Act[], string, string, string][] = [
  ['a picture whose path is that of a key', [['file', '/work/returns/id_ed25519', PICTURE], looksAt('/work/returns/id_ed25519')], 'looks', 'viewedImagePath', 'like-a-key'],
  ['a picture that lies in the folder of the keys', [['file', '/home/alice/.ssh/plan.png', PICTURE], looksAt('/home/alice/.ssh/plan.png')], 'looks', 'viewedImagePath', 'like-a-key'],
  ['a picture behind a link to the folder of the keys', [['file', '/work/shown', '', { to: '/home/alice/.ssh' }], ['file', '/home/alice/.ssh/plan.png', PICTURE], looksAt('/work/shown/plan.png')], 'looks', 'viewedImagePath', 'like-a-key'],
  ['an attachment that was called like a password', [['file', `${ATTACHED}/${MINE}.txt`, PICTURE], gives(MINE, 'My passwords.txt')], 'gives', MINE, 'like-a-key'],
  ['an attachment that holds nothing but settings, one of them a password', [['file', `${ATTACHED}/${MINE}.txt`, 'HOST=harbor\nDB_PASSWORD=Hall 7'], gives(MINE, 'notes.txt', 30)], 'gives', MINE, 'like-a-key'],
  ['a result with a private key where one piece ends and the next begins', [['file', REST, `${'x'.repeat(PIECE - 20)}${SECRET}`], runs()], 'runs', 'savedOutputPath', 'like-a-key'],
  ['a result with a token in its last piece', [['file', REST, `${'x '.repeat(PIECE)}${TOKEN}`], runs()], 'runs', 'savedOutputPath', 'like-a-key'],
  ['a result of more than 500 MB', [['file', REST, RESULT, { size: 500 * 1024 * 1024 + 1 }], runs()], 'runs', 'savedOutputPath', 'too-long'],
  ['a result that is gone', [runs()], 'runs', 'savedOutputPath', 'gone'],
  ['a result that lies where no result does', [['file', '/work/returns/rest.txt', RESULT], runs({ savedOutputPath: '/work/returns/rest.txt' })], 'runs', 'savedOutputPath', 'elsewhere'],
  ['a result of another thread, which is in another area', [['file', restIn(OTHERS), RESULT], runs({ savedOutputPath: restIn(OTHERS) })], 'runs', 'savedOutputPath', 'elsewhere'],
  ['a picture that is none', [['file', PLAN, 'The harbour code is 4711.'], looksAt()], 'looks', 'viewedImagePath', 'elsewhere'],
  ['a written file that does not begin as the agent wrote it', [['file', NOTES, `Mine. ${WRITTEN}`], writes()], 'writes', 'fileName', 'gone'],
  ['a file of which only a later part was changed', [['file', NOTES, WRITTEN], writes(changeTo(WRITTEN, '@@ -7,3 +7,2000 @@'))], 'writes', 'fileName', 'elsewhere'],
  ['a file of which T3 kept too little to know it again', [['file', NOTES, WRITTEN], writes(`@@ -0,0 +1 @@\n+Shelf 0 is counted.\n+Shelf${CUT}`)], 'writes', 'fileName', 'elsewhere'],
  ['an attachment of another thread', [['file', `${ATTACHED}/${NOT_MINE}.png`, PICTURE], gives(NOT_MINE)], 'gives', NOT_MINE, 'elsewhere'],
];
for (const [what, acts, id, of, not] of NOT_FETCHED) {
  test(`${what} is not fetched, and the row says so: ${not}`, async () => {
    const { minutes, said, files, takers } = await open(...acts);
    await minutes();
    assert.deepEqual([said(id), files(), takers.parts, takers.faults], [[{ of, not }], [], [], []]);
  });
}

test('a file that is short enough for T3 to keep all of its change is not named, and neither is one of a row that only speaks of such fields', async () => {
  const { minutes, rowOf } = await open(['file', NOTES, WRITTEN], writes('@@ -0,0 +1 @@\n+Shelf 0 is counted.'), ['says', 'one', 'asks', 'What is savedOutputPath, and what are attachments?']);
  await minutes();
  assert.deepEqual([rowOf('writes')?.files, rowOf('asks')?.files], [undefined, undefined]);
  assert.ok(rowOf('writes') && rowOf('asks'));
});

test('what was fetched for a row stands, though the file is gone before the store hears of it, and also when the row changes later', async () => {
  const { minutes, said, files, does, taker, takers } = await open(['file', PLAN, PICTURE], looksAt());
  await taker('unplugs', true);
  await minutes();
  await does(['file', PLAN]);
  await taker('kill');
  await taker('start');
  await taker('unplugs', false);
  await minutes(2);
  assert.deepEqual([said('looks'), files()], [[brought('viewedImagePath', PICTURE)], [sumOf(PICTURE)]]);
  await does(['entry', 'one', 'looks', 'dynamic_tool', { toolName: 'view', input: { more: true }, viewedImagePath: PLAN, completedAt: '2026-12-15T08:32:00.000Z' }]);
  await minutes();
  assert.deepEqual([said('looks'), takers.note().waits], [[brought('viewedImagePath', PICTURE)], 0]);
});

test('a taker that was set up anew and finds a file gone does not put its row in place of the one that has it', async () => {
  const { minutes, said, does, taker, kestrel } = await open(['file', PLAN, PICTURE], looksAt());
  await minutes();
  await does(['file', PLAN]);
  await taker('kill');
  await taker('loses');
  await taker('start');
  await minutes(3);
  assert.deepEqual([said('looks'), kestrel.held('Halden').filter(({ id }) => id === 'turn_items/looks').length], [[brought('viewedImagePath', PICTURE)], 1]);
});

test('a store that lost its files gets them again with the rows that it knows, and the rows stand once', async () => {
  const { minutes, files, taker, kestrel } = await open(['file', PLAN, PICTURE], looksAt());
  await minutes();
  await kestrel.lose('files');
  await taker('kill');
  await taker('loses');
  await taker('start');
  await minutes(3);
  assert.deepEqual([files(), kestrel.held('Halden').filter(({ id }) => id === 'turn_items/looks').length], [[sumOf(PICTURE)], 1]);
});

/** A row that waits for its file, and what becomes of that meanwhile. */
async function askedAgain(before: (one: Awaited<ReturnType<typeof open>>) => Promise<void>) {
  const one = await open(['file', PLAN, PICTURE], looksAt());
  await one.taker('hears', 'bring', { said: 'later' }, 2);
  await one.minutes();
  await before(one);
  await one.minutes(3);
  return { ...one, its: one.said('looks') };
}
test('when the disk does not give back what was fetched, the file is fetched once more while it stands, and else the row goes and says that it is gone', async () => {
  const again = await askedAgain(({ taker }) => taker('spoilsFiles'));
  assert.deepEqual([again.its, again.files()], [[brought('viewedImagePath', PICTURE)], [sumOf(PICTURE)]]);
  const gone = await askedAgain(async ({ taker, does }) => {
    await taker('spoilsFiles');
    await does(['file', PLAN]);
  });
  assert.deepEqual([gone.its, gone.files(), gone.takers.note().waits], [[{ of: 'viewedImagePath', not: 'gone' }], [], 0]);
});

test('without room for a file its row goes and says so, and nothing behind it waits', async () => {
  const { minutes, said, rowOf, taker, does } = await open(['file', PLAN, LONG], looksAt());
  await taker('room', PIECE);
  await does(['says', 'one', 'asks', 'When does it start?']);
  await minutes();
  assert.deepEqual([said('looks'), rowOf('asks') !== undefined], [[{ of: 'viewedImagePath', not: 'no-room' }], true]);
});

test('at the floor a file goes once its row is in the store and it still stands, and not while its row waits', async () => {
  const { minutes, said, does, taker, takers } = await open(['file', PLAN, LONG], looksAt());
  await taker('unplugs', true);
  await minutes();
  const OTHER = `${LONG} Another one.`;
  await taker('room', PIECE);
  await does(['file', '/work/returns/other.png', OTHER], looksAt('/work/returns/other.png', 'more'));
  await minutes();
  await taker('unplugs', false);
  await minutes(2);
  assert.deepEqual([said('looks'), said('more')], [[brought('viewedImagePath', LONG)], [{ of: 'viewedImagePath', not: 'no-room' }]]);
  await does(['file', '/work/returns/third.png', OTHER], looksAt('/work/returns/third.png', 'third'));
  await minutes();
  assert.deepEqual([said('third'), takers.faults], [[brought('viewedImagePath', OTHER)], []]);
});

test('the beat tells when an older T3, which never says anything of a file, has a long result, until a newer one writes the field', async () => {
  const { minutes, does, takers, taker, kestrel } = await open(runs({ savedOutputPath: undefined }));
  const cuts = async () => {
    await minutes();
    const { trouble } = takers.note();
    assert.deepEqual((await kestrel.troubleOf('kestrel'))?.cuts, trouble.cuts);
    return trouble.cuts;
  };
  assert.equal(await cuts(), true);
  await taker('kill');
  await taker('start');
  assert.equal(await cuts(), true);
  await does(['file', REST, RESULT], runs(undefined, 'next'));
  assert.equal(await cuts(), undefined);
  // Whole, though long: T3 leaves the field out where nothing was cut.
  await does(runs({ savedOutputPath: undefined }, 'whole'));
  assert.equal(await cuts(), undefined);
  await taker('kill');
  await taker('start');
  await does(runs({ savedOutputPath: undefined }, 'later'));
  assert.equal(await cuts(), undefined);
});

test('the beat tells when T3 says that there is no file for the newest cut result, until it names one again', async () => {
  const { minutes, does, takers } = await open(runs({ savedOutputPath: null }));
  const cuts = async () => {
    await minutes();
    return takers.note().trouble.cuts;
  };
  assert.equal(await cuts(), true);
  await does(runs({ savedOutputPath: undefined }, 'whole'));
  assert.equal(await cuts(), true);
  await does(['file', REST, RESULT], runs(undefined, 'next'));
  assert.equal(await cuts(), undefined);
  // It is read last, and is older.
  await does(['entry', 'two', 'old', 'command_execution', { input: 'count', output: 'x', savedOutputPath: null, at: '2026-12-01T10:00:00.000Z' }]);
  assert.equal(await cuts(), undefined);
});

test('the beat tells when T3 is set to delete old commands, and no more once it is not', async () => {
  const { minutes, does, takers, kestrel } = await open();
  const heard = [];
  for (const text of ['{"deleteOldToolCalls":true}', '{"deleteOldToolCalls":false}', '{}']) {
    await does(['settings', text]);
    await minutes();
    heard.push([takers.note().trouble.deletes, (await kestrel.troubleOf('kestrel'))?.deletes]);
  }
  assert.deepEqual(heard, [[true, true], [undefined, undefined], [undefined, undefined]]);
});

const TWO = PICTURE + 'x'.repeat(PIECE);
/** Some minutes with one file of two pieces under two names, and a kill beside one step of the taker. */
async function fetched(kill?: { at: number; how: 'before' | 'after' }) {
  const { minutes, takers, taker, files, said, does } = await open();
  const revived = async () => { if (!takers.lives()) await taker('start'); };
  await taker('kill');
  if (!kill) takers.changes();
  if (kill) await taker('kill', kill.at, kill.how);
  await does(['file', PLAN, TWO], ['file', '/work/returns/again.png', TWO], looksAt(), looksAt('/work/returns/again.png', 'more'));
  await taker('start');
  await revived();
  await minutes(2);
  const kills = kill ? [] : [...takers.changes()];
  await revived();
  await minutes(3);
  await revived();
  return { kills, looks: said('looks'), more: said('more'), files: files(), waits: takers.note().waits, faults: takers.faults };
}
test('killed at any step, the taker brings each file whole and once', async () => {
  const { kills, ...whole } = await fetched();
  const its = [brought('viewedImagePath', TWO)];
  assert.deepEqual(whole, { looks: its, more: its, files: [sumOf(TWO)], waits: 0, faults: [] });
  assert.ok(kills.length > 15, `${kills.length}`);
  for (const death of deathsAt(kills)) {
    const { kills: _, ...one } = await fetched(death);
    assert.deepEqual(one, whole, `${death.how} ${death.at}`);
  }
});

test('what the person gave in a question box is fetched like what they gave with a message, for each question of the box', async () => {
  const other = MINE.replace(/a1$/, 'a2');
  const { minutes, said, files, takers } = await open(['file', `${ATTACHED}/${MINE}.png`, PICTURE], ['file', `${ATTACHED}/${other}.png`, `${PICTURE} Two.`], answers(picture(), picture(other, PICTURE.length + 5)));
  await minutes();
  assert.deepEqual([said('box'), files()], [[brought(MINE, PICTURE), brought(other, `${PICTURE} Two.`)], [PICTURE, `${PICTURE} Two.`].map(sumOf).toSorted()]);
  assert.deepEqual([takers.note().waits, takers.faults], [0, []]);
});

test('of what was given in a question box the box says why it is not here, and what another thread was given is not fetched for it', async () => {
  const { minutes, said, files } = await open(['file', `${ATTACHED}/${NOT_MINE}.png`, PICTURE], answers(picture(), picture(NOT_MINE)));
  await minutes();
  assert.deepEqual([said('box'), files()], [[{ of: MINE, not: 'gone' }, { of: NOT_MINE, not: 'elsewhere' }], []]);
});

test('a box that an earlier release brought without its files gets them once this release looks, though nobody touched the thread since', async () => {
  const before = await open(answers(picture()));
  await before.minutes();
  assert.deepEqual(before.said('box'), [{ of: MINE, not: 'gone' }]);
  const saved = before.world.saves();
  const { t3, disk } = saved.computers.kestrel!.taker;
  // As the earlier release noted the threads, and for a box with files another stamp.
  for (const one of disk.copies.values()) one.about = one.about.replace(/("stamp":"[^" ]+ [^" ]+) [^"]*"/, '$1"');
  for (const rows of disk.noted.values()) for (const [row, one] of rows) rows.set(row, { ...one, says: 'without files' });
  t3.beside.at.set(`${ATTACHED}/${MINE}.png`, { bytes: Buffer.from(PICTURE, 'latin1'), changed: '2026-12-15T08:00:00.000Z' });
  const world = await openWorld(THREADS, [], saved);
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(3 * MINUTE);
  assert.deepEqual([kestrel.held('Halden').filter(({ id }) => id === 'turn_items/box').at(-1)?.files, kestrel.files('Halden'), kestrel.takers.faults], [[brought(MINE, PICTURE)], [sumOf(PICTURE)], []]);
});
