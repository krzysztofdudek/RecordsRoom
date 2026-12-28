import assert from 'node:assert/strict';
import test from 'node:test';
import { deathsAt } from '../../sim/taker.ts';
import { openWorld } from '../../sim/world.ts';
import { FIRST_DAY, LONG_AGO, PROJECTS, THREADS } from '../../sim/worlds/threads.ts';
import { rowText } from '../../src/both/conversations/offers.ts';

const { 'Halden.json': HALDEN, 'Studio.json': STUDIO } = THREADS.computers.kestrel!.cards as Record<string, { recognise: object }>;
const MINUTE = 60;
const HOUR = 60 * MINUTE;
type Shown = { id: { outside: string }; place: { outside: string }; who: string; name?: { outside: string }; project?: { outside: string }; back?: true; text: { outside: string }; title: { outside: string } };

/** Kestrel with three projects and a thread in each of Halden and Studio, or with these moves of T3. The taker has run for a minute, so it knows the cards. */
async function open(first: unknown[][] = [['thread', 'one', 'returns', 'The pilot']]) {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const { takers } = kestrel;
  const t3 = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  const does = (act: string, ...given: unknown[]) => t3('t3', act, ...given);
  for (const project of PROJECTS) await does('project', ...project);
  await kestrel.taker('start');
  await world.pass(MINUTE);
  for (const [act, ...given] of first) await does(act as string, ...given);
  const minute = () => world.pass(MINUTE);
  await minute();
  takers.sent.length = 0;
  const held = (area = 'Halden') => kestrel.held(area).filter(({ id }) => id.startsWith('messages/')).map(({ id }) => id.slice(9));
  const find = async (words: string, more: object = {}, area = 'Halden') => {
    await world.pass(2);
    return ((await kestrel.ask(area, { words: [words], ...more })).said as { results: Shown[] }).results;
  };
  return { world, kestrel, takers, taker: kestrel.taker, does, minute, held, find, trouble: () => takers.note().trouble };
}
const byWhom = (found: Shown[]) => found.map(({ id, who }) => [id.outside, who]);
/** What lies in the store as it stands now: the newest text of each message. */
const textsOf = (kestrel: Awaited<ReturnType<typeof open>>['kestrel'], id: string, area = 'Halden') => kestrel.held(area).filter((one) => one.id === `messages/${id}`).map(({ text }) => (JSON.parse((JSON.parse(text) as { row: { payload_json: string } }).row.payload_json) as { text: string }).text);
const CALM = { ofNoArea: [], unsure: [], noFolder: 0, missing: ['claude-code'], tooLong: 0, unread: 0 };

test('of five messages under the role of the person each has its writer', async () => {
  const { kestrel, world, find } = await open([
    ...FIRST_DAY,
    // An agent started this thread, and that changes nothing about what the person says in it.
    ['thread', 'started', 'returns', 'The harbour', { createdBy: 'agent', creationSource: 'mcp' }],
    ['says', 'started', 'order', 'Count the harbour cranes.', { createdBy: 'agent', creationSource: 'mcp', senderThreadId: 'one' }],
    ['says', 'started', 'typed', 'Leave the harbour lamps.'],
    ['says', 'started', 'told', 'The harbour helper has ended.', { createdBy: 'system', creationSource: 'server' }],
  ]);
  // The original of the thread that moved, as mill brought it.
  const original = { payload_json: JSON.stringify({ id: 'first', role: 'user', text: 'The scanners need new batteries.', createdBy: 'user', creationSource: 'web' }), message_id: 'first', thread_id: 'far', run_id: 'run-7', created_at: LONG_AGO, updated_at: LONG_AGO };
  await kestrel.bring([{ area: 'Halden', source: 't3', place: 'far', id: 'messages/first', version: LONG_AGO, said: LONG_AGO, text: rowText({ id: 'messages/first', row: original }) }], 'mill');
  await world.pass(2);
  assert.deepEqual(byWhom(await find('harbour lamps')), [['messages/typed', 'the person, typed or pasted']]);
  assert.deepEqual(byWhom(await find('harbour cranes')), [['messages/order', 'an agent']]);
  assert.deepEqual(byWhom(await find('harbour helper')), [['messages/told', 'a program']]);
  // The copy meets its original, so the words stand once and are the person's.
  assert.deepEqual(byWhom(await find('batteries')), [['messages/first', 'the person, typed or pasted']]);
  assert.deepEqual(byWhom(await find('labels fade')), [['messages/alone', 'nobody knows who']]);
});

test('a message written while the agent works is the person\'s, and of a quotation the passage is the agent\'s and the comment the person\'s', async () => {
  const { find } = await open(FIRST_DAY);
  assert.deepEqual(byWhom(await find('forklifts')), [['messages/meanwhile', 'the person, typed or pasted']]);
  assert.deepEqual(byWhom(await find('shelves are empty')), [['messages/quotes', 'the person, typed or pasted']]);
  assert.deepEqual(byWhom(await find('starts on Monday', { who: 'person' })), []);
  assert.deepEqual(byWhom(await find('starts on Monday')).toSorted(), [['messages/answer', 'an agent'], ['messages/quotes', 'an agent']]);
});

test('an answer in a question box stands with its question, once, and is the person\'s', async () => {
  const { find } = await open([...FIRST_DAY, ['turn', 'one', 'run-2', 'completed'], ['says', 'one', 'next', 'Go on.', { run: 'run-2' }]]);
  assert.deepEqual(byWhom(await find('after the inventory')), [['turn_items/box', 'the person, answering']]);
  assert.deepEqual(byWhom(await find('suits the harbour')), [['turn_items/box', 'an agent']]);
});

const backs = (found: Shown[]) => found.map(({ id, back }) => [id.outside, back]);
test('an answer in a box that repeats in a message is found once, and is an agent\'s when only the message says so', async () => {
  const { find, does, minute } = await open();
  const box = (id: string, requestId: string, answer: string) => does('entry', 'one', id, 'user_input_request', { requestId, questions: [{ id: 'when', question: `Which week suits the ${id}?` }], questionAnswer: { answers: { when: answer } } });
  await box('harbour', 'ask-1', 'The second, after the inventory.');
  await does('says', 'one', 'async-answer:ask-1', 'Which week suits the harbour?\nThe second, after the inventory.');
  await box('mill', 'ask-2', 'The third, after the audit.');
  await minute();
  assert.deepEqual([byWhom(await find('after the inventory')), byWhom(await find('suits the harbour'))], [[['turn_items/harbour', 'the person, answering']], [['turn_items/harbour', 'an agent']]]);
  // T3 may write the message a moment later.
  await does('says', 'one', 'async-answer:ask-2', 'Which week suits the mill?\nThe third, after the audit.', { createdBy: 'agent', creationSource: 'mcp' });
  await minute();
  assert.deepEqual([byWhom(await find('after the audit')), await find('after the audit', { who: 'person' })], [[['turn_items/mill', 'an agent']], []]);
});

test('a message whose turn was taken back says so, also when that comes later, and no more when T3 undoes it', async () => {
  const { find, does, minute } = await open(FIRST_DAY);
  const told = async () => [backs(await find('When does the pilot start', { who: 'person' })), backs(await find('after the inventory'))];
  const [plain, back] = [[[['messages/asks', undefined]], [['turn_items/box', undefined]]], [[['messages/asks', true]], [['turn_items/box', true]]]];
  assert.deepEqual(await told(), plain);
  await does('turn', 'one', 'run-1', 'rolled_back');
  await minute();
  assert.deepEqual(await told(), back);
  await does('turn', 'one', 'run-1', 'completed');
  await minute();
  assert.deepEqual(await told(), plain);
  await does('turn', 'one', 'run-1', 'rolled_back');
  await minute();
  assert.deepEqual(await told(), back);
});

test('a message says that its turn was taken back in each area, though the turn stands in one, also when a taker set up anew brings it', async () => {
  const { find, does, minute, taker, kestrel } = await open([['thread', 'one', 'returns'], ['turn', 'one', 'run-1', 'completed'], ['says', 'one', 'a', 'The ramps are steep.']]);
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'b', 'The poster is blue.');
  await minute();
  const told = async () => [backs(await find('ramps')), backs(await find('poster', {}, 'Studio'))];
  const turns = () => ['Halden', 'Studio'].map((area) => kestrel.held(area).filter(({ id }) => id.startsWith('runs/')).length);
  assert.deepEqual([await told(), turns()], [[[['messages/a', undefined]], [['messages/b', undefined]]], [1, 0]]);
  await taker('kill');
  await taker('loses');
  await does('turn', 'one', 'run-1', 'rolled_back');
  await taker('start');
  await minute();
  await minute();
  const back = [[['messages/a', true]], [['messages/b', true]]];
  assert.deepEqual([await told(), turns()], [back, [2, 0]]);
  await taker('kill');
  await taker('loses');
  await taker('start');
  await minute();
  await minute();
  assert.deepEqual([await told(), turns()], [back, [2, 0]]);
});

test('when a turn of many rows is taken back each of them comes once more, and none again for whatever happens then', async () => {
  const { does, minute, taker, kestrel, takers } = await open([
    ['thread', 'one', 'returns'], ['turn', 'one', 'run-0', 'completed'], ['says', 'one', 'before', 'The doors are open.', { run: 'run-0' }], ['turn', 'one', 'run-1', 'completed'],
    ...Array.from({ length: 30 }, (_, n) => ['says', 'one', `m${n}`, `Ramp ${n} is steep.`]), ...Array.from({ length: 30 }, (_, n) => ['entry', 'one', `e${n}`, 'command_execution', { input: `ls ${n}` }]),
  ]);
  const rows = () => kestrel.held('Halden').filter(({ id }) => /^(messages|turn_items)\//.test(id)).length;
  assert.equal(rows(), 61);
  await does('turn', 'one', 'run-1', 'rolled_back');
  await minute();
  assert.equal(rows(), 121);
  const read = takers.read.length;
  await does('turn', 'one', 'run-2', 'completed');
  await does('says', 'one', 'then', 'The lamps are dim.', { run: 'run-2' });
  await minute();
  assert.deepEqual(takers.read.slice(read).filter((id) => /^(messages|turn_items)\//.test(id)), ['messages/then']);
  await taker('kill');
  await taker('loses');
  await taker('start');
  await minute();
  await minute();
  assert.equal(rows(), 122);
});

test('a thread of a helper, and one of another program than Claude Code, go the same way', async () => {
  const { find, held } = await open([
    ['thread', 'helper', 'returns', 'The helper', { createdBy: 'agent', creationSource: 'provider' }],
    ['session', 'helper', 'session-2', 'native-2', 'githubCopilot'],
    ['says', 'helper', 'order', 'Count the pallets.', { createdBy: 'agent', creationSource: 'provider' }],
    ['says', 'helper', 'unsigned', 'Count the ladders.', { createdBy: 'user', creationSource: 'provider' }],
    ['thread', 'other', 'returns', 'The crates'],
    ['session', 'other', 'session-1', 'native-1', 'githubCopilot'],
    ['says', 'other', 'asks', 'Who counts the crates?'],
    ['entry', 'other', 'call', 'command_execution', { input: 'ls crates', output: 'three crates' }],
  ]);
  assert.deepEqual([byWhom(await find('pallets')), byWhom(await find('ladders')), byWhom(await find('counts the crates'))], [[['messages/order', 'an agent']], [['messages/unsigned', 'nobody knows who']], [['messages/asks', 'the person, typed or pasted']]]);
  assert.equal(held().length, 3);
});

test('what is said comes in the next minute, also after the clock was set back an hour, and a row with an earlier time than before comes too', async () => {
  const { kestrel, does, minute, held } = await open();
  await does('says', 'one', 'a', 'When?');
  await minute();
  await kestrel.set('2026-12-15T07:40:00.000Z');
  await does('says', 'one', 'b', 'And now?');
  await minute();
  assert.deepEqual(held(), ['a', 'b']);
  await does('says', 'one', 'a', 'When exactly?', { at: '2026-12-15T06:00:00.000Z' });
  await minute();
  assert.deepEqual(textsOf(kestrel, 'a'), ['When?', 'When exactly?']);
});

for (const when of ['before', 'after'] as const) test(`after a clock was set back an answer looked through nothing of what was said since, ${when} the next look, and still waits`, async () => {
  const { world, kestrel, does, minute, taker, held } = await open();
  await does('says', 'one', 'a', 'When?');
  await minute();
  await kestrel.set('2026-12-15T07:40:00.000Z');
  if (when === 'after') await world.pass(MINUTE + 1);
  const said = kestrel.now();
  await taker('hears', 'bring', { said: 'failed' }, 2, 'messages/b');
  await does('says', 'one', 'b', 'And now?');
  const upTo = async () => ((await kestrel.ask('Halden', { words: ['forklift'] })).said as { upTo: string }).upTo;
  for (let n = 0; n < 2; n++) {
    await minute();
    assert.deepEqual([held(), await upTo() < said], [['a'], true], await upTo());
  }
  await world.pass(HOUR);
  assert.deepEqual([held(), await upTo() > said], [['a', 'b'], true]);
});

test('two words in one moment both come, also when the taker looked between them', async () => {
  const { does, minute, held, taker } = await open();
  await does('says', 'one', 'a', 'When?');
  await taker('kill');
  await taker('start');
  await does('says', 'one', 'b', 'And now?');
  await minute();
  assert.deepEqual(held(), ['a', 'b']);
  const { kestrel } = await open();
  assert.deepEqual(kestrel.held('Studio'), []);
});

test('a change in a table that nobody reads changes nothing, and T3 of another form is not read and never called quiet', async () => {
  const { kestrel, does, minute, held, takers, trouble } = await open();
  await does('elsewhere');
  await minute();
  assert.deepEqual([takers.sent, trouble()], [['beat'], CALM]);
  const { t3 } = takers.note();
  await does('says', 'one', 'a', 'When?');
  await does('not', 'changed');
  await minute();
  await minute();
  const told = { ...CALM, t3: { why: 'changed', since: t3 } };
  assert.deepEqual([held(), trouble(), await kestrel.troubleOf('kestrel')], [[], told, told]);
  await does('not');
  await minute();
  assert.deepEqual([held(), trouble()], [['a'], CALM]);
});

test('of threads that wait the one that T3 changed last comes first, also when all were copied in one look', async () => {
  const { kestrel, does, minute, held } = await open([]);
  await kestrel.taker('kill');
  for (const [n, thread] of ['old', 'middle', 'new'].entries()) {
    await does('thread', thread, 'returns', 'The pilot');
    await does('says', thread, thread, 'When?');
    if (n < 2) await minute();
  }
  await kestrel.taker('start');
  await minute();
  assert.deepEqual(held(), ['new', 'middle', 'old']);
});

test('a row of a kind that nobody knows comes in whole, and only it is strange', async () => {
  const { kestrel, does, minute, find, held } = await open();
  await does('entry', 'one', 'new', 'hologram', { shape: 'a pallet' });
  await does('says', 'one', 'a', 'And the ramps?');
  await minute();
  const piece = kestrel.held('Halden').find(({ id }) => id === 'turn_items/new')!;
  assert.match(piece.text, /hologram.*a pallet/);
  assert.deepEqual([byWhom(await find('ramps')), held()], [[['messages/a', 'the person, typed or pasted']], ['a']]);
  const entries = await kestrel.entries('Halden', { source: 't3', place: 'one', id: 'turn_items/new' });
  assert.deepEqual(entries.map(({ holds }) => holds?.strange), [true]);
});

test('a row that is still written waits, comes whole, and one that is changed later is found by its newest text alone', async () => {
  const { kestrel, does, minute, held, find } = await open();
  await does('says', 'one', 'a', 'The ramps', { role: 'assistant', createdBy: 'agent', creationSource: 'provider', streaming: true });
  await minute();
  assert.deepEqual(held(), []);
  await does('says', 'one', 'a', 'The ramps are steep.', { role: 'assistant', createdBy: 'agent', creationSource: 'provider' });
  await minute();
  assert.deepEqual(textsOf(kestrel, 'a'), ['The ramps are steep.']);
  await does('says', 'one', 'a', 'The ramps are flat.', { role: 'assistant', createdBy: 'agent', creationSource: 'provider' });
  await minute();
  assert.deepEqual([(await find('ramps')).map(({ text }) => text.outside), await find('steep')], [['The ramps are flat.'], []]);
});

test('a row that nobody finishes comes as it is after an hour, and once', async () => {
  const { does, minute, world, held, takers } = await open();
  await does('says', 'one', 'a', 'The ramps', { role: 'assistant', streaming: true });
  await world.pass(59 * MINUTE);
  assert.deepEqual(held(), []);
  await minute();
  assert.deepEqual(held(), ['a']);
  await world.pass(HOUR + MINUTE);
  assert.equal(takers.sent.filter((one) => one !== 'beat').length, 1);
});

test('the hour of a row that nobody finishes goes on when the taker starts again, and a row whose time is far ahead does not wait for it', async () => {
  const { kestrel, does, minute, world, held, taker } = await open();
  await does('says', 'one', 'a', 'The ramps', { role: 'assistant', streaming: true });
  await does('entry', 'one', 'b', 'command_execution', { status: 'running', input: 'ls' });
  for (let n = 0; n < 2; n++) {
    await world.pass(29 * MINUTE);
    await taker('kill');
    await taker('start');
  }
  assert.deepEqual(held(), []);
  await minute();
  await minute();
  assert.deepEqual([held(), kestrel.held('Halden').some(({ id }) => id === 'turn_items/b')], [['a'], true]);
  await does('says', 'one', 'ahead', 'The lamps', { role: 'assistant', streaming: true, at: '2027-12-15T08:30:00.000Z' });
  await minute();
  assert.deepEqual(held(), ['a', 'ahead']);
});

test('of a thread that T3 deletes while the store is away all comes but its last minute', async () => {
  const { taker, does, minute, held, takers } = await open();
  await taker('unplugs', true);
  for (const id of ['a', 'b', 'c']) {
    await does('says', 'one', id, `After the audit, ${id}.`);
    await minute();
  }
  await does('says', 'one', 'last', 'And this.');
  await does('deletes', 'one');
  await minute();
  const { waits, alone } = takers.note();
  assert.ok(waits > 0 && alone === waits);
  await taker('unplugs', false);
  await minute();
  assert.deepEqual(held(), ['a', 'b', 'c']);
});

test('a row changed twice while the store is away comes with the newest text last, and no delivery holds two texts of it', async () => {
  const { kestrel, taker, does, minute, takers } = await open();
  await taker('unplugs', true);
  for (const text of ['one', 'two', 'three']) {
    await does('says', 'one', 'a', text);
    await minute();
  }
  takers.sent.length = 0;
  await taker('unplugs', false);
  await minute();
  assert.equal(textsOf(kestrel, 'a').at(-1), 'three');
  assert.ok(takers.sent.every((one) => one === 'beat' || new Set(one).size === one.length));
});

test('an older text that the store did not take is not sent again behind the newer one', async () => {
  const { kestrel, world, taker, does, minute } = await open();
  await does('says', 'one', 'a', 'one');
  await taker('hears', 'bring', { said: 'taken', things: [{ said: 'failed' }, { said: 'here' }] }, 1, 'messages/a');
  await does('says', 'one', 'b', 'beside');
  await minute();
  await does('says', 'one', 'a', 'two');
  await world.pass(2 * HOUR);
  assert.deepEqual(textsOf(kestrel, 'a'), ['two']);
});

test('a thread that goes to a project of the same area goes on there, and nothing waits', async () => {
  const { does, minute, held, find, trouble } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await does('says', 'one', 'b', 'The lamps are dim.');
  await does('moves', 'one', 'audit');
  await does('says', 'one', 'c', 'The doors are open.');
  await minute();
  await does('says', 'one', 'd', 'The floor is wet.');
  await minute();
  assert.deepEqual([held().toSorted(), trouble()], [['a', 'b', 'c', 'd'], CALM]);
  assert.deepEqual([(await find('ramps'))[0]?.project?.outside, (await find('floor'))[0]?.project?.outside], ['Returns', 'Audit']);
});

test('a thread that goes to a project of another area stands in both, each word where it was said, also when a word is finished or changed there', async () => {
  const { kestrel, does, minute, held, trouble } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await does('says', 'one', 'half', 'The lamps', { role: 'assistant', streaming: true });
  await minute();
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'b', 'The poster is blue.');
  await does('says', 'one', 'half', 'The lamps are dim.', { role: 'assistant' });
  await does('says', 'one', 'a', 'The ramps are flat.');
  await minute();
  assert.deepEqual([held().toSorted(), held('Studio'), trouble()], [['a', 'a', 'half'], ['b'], CALM]);
  assert.deepEqual(textsOf(kestrel, 'a').at(-1), 'The ramps are flat.');
  // And back again.
  await does('moves', 'one', 'returns');
  await minute();
  await does('says', 'one', 'c', 'The doors are open.');
  await minute();
  assert.deepEqual([held().toSorted(), held('Studio')], [['a', 'a', 'c', 'half'], ['b']]);
});

test('what was said while T3 could not be read stands where it was said, and in neither area when the thread went in a way that nobody knows', async () => {
  const { kestrel, does, minute, held, trouble, takers, taker } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await does('not', 'busy');
  await does('says', 'one', 'b', 'The lamps are dim.');
  await minute();
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'c', 'The poster is blue.');
  await minute();
  await does('not');
  await minute();
  assert.deepEqual([held(), held('Studio'), trouble()], [['a', 'b'], ['c'], CALM]);
  const { t3: since } = takers.note();
  await does('not', 'busy');
  await does('moves', 'one', 'returns', 'thread.carried');
  await does('says', 'one', 'e', 'The floor is wet.');
  await minute();
  await does('not');
  await minute();
  const until = takers.note().t3;
  await does('says', 'one', 'd', 'The brush is wet.');
  await minute();
  const stays = [{ why: 'moved', conversations: 1 }];
  const told = { ...CALM, moved: [{ conversation: 'one', from: '/work/studio', to: '/work/returns', since, until }], stays };
  assert.deepEqual([held(), held('Studio'), trouble(), await kestrel.troubleOf('kestrel')], [['a', 'b', 'd'], ['c'], told, { ...CALM, stays }]);
  // It is the same after a new start, and once both belong to one area they go there.
  await taker('kill');
  await taker('start');
  assert.deepEqual([held(), held('Studio'), trouble()], [['a', 'b', 'd'], ['c'], told]);
});

test('the store hears of a T3 that somebody holds for an hour, and not before', async () => {
  const { does, world, trouble, held, minute } = await open();
  await does('not', 'busy');
  await does('says', 'one', 'a', 'When?');
  await world.pass(59 * MINUTE);
  assert.deepEqual(trouble(), CALM);
  await minute();
  assert.equal(trouble().t3.why, 'busy');
  await does('not');
  await minute();
  assert.deepEqual([trouble(), held()], [CALM, ['a']]);
});

test('set up anew, the taker brings everything again, nothing stands twice, and a thread that had moved stays in both areas', async () => {
  const { kestrel, does, minute, taker, held } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  // The last row that comes again is one of the first area.
  await does('entry', 'one', 'thought', 'reasoning', { text: 'The ramps.' });
  await minute();
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'b', 'The poster is blue.');
  await minute();
  await taker('kill');
  await taker('loses');
  await taker('start');
  await minute();
  await does('says', 'one', 'c', 'The brush is wet.');
  await minute();
  await minute();
  assert.deepEqual([held(), held('Studio'), kestrel.takers.faults], [['a'], ['b', 'c'], []]);
});

test('set up anew after a card gave the folder to another area, the taker learns from the store where a thread stands, and new words follow it', async () => {
  const { kestrel, does, minute, taker, held, trouble } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await taker('kill');
  await taker('loses');
  await kestrel.card('Halden.json', { ...HALDEN, recognise: { folders: ['/work/audit'] } });
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/work/studio', '/work/returns'] } });
  await taker('start');
  await minute();
  await minute();
  assert.equal(kestrel.takers.areaOf('one returns'), 'Halden');
  await does('says', 'one', 'b', 'The lamps are dim.');
  await minute();
  assert.deepEqual([held(), held('Studio'), trouble()], [['a', 'b'], [], CALM]);
});

test('of a thread that went to another area before, and whose folder a card gave to a third since, a taker set up anew brings what is new to the third, and nothing twice', async () => {
  const { kestrel, does, minute, taker, held } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'b', 'The poster is blue.');
  await does('says', 'one', 'c', 'The brush is wet.');
  await minute();
  await taker('kill');
  await taker('loses');
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: [] } });
  await kestrel.card('Halden.json', { ...HALDEN, recognise: { folders: ['/work/audit'] } });
  await kestrel.card('Garden.json', { ...STUDIO, name: 'Garden' });
  await kestrel.allows();
  await taker('start');
  await minute();
  await minute();
  await does('says', 'one', 'd', 'The easel is old.');
  await minute();
  assert.deepEqual([held(), held('Studio'), held('Garden'), kestrel.takers.areaOf('one studio')], [['a'], ['b', 'c'], ['d'], 'Garden']);
});

// T3 keeps the words of a message twice in its row, so 6 MB of them are too long already.
test('a row that no delivery could take is not read, the state counts it, and what comes behind it goes on, until it is short again', async () => {
  const { does, minute, taker, held, trouble, takers } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await does('says', 'one', 'long', 'lamp '.repeat(1_200_000));
  await does('says', 'one', 'b', 'The doors are open.');
  await minute();
  const told = { ...CALM, tooLong: 1 };
  assert.deepEqual([held(), trouble(), takers.note().waits, takers.read.includes('messages/long')], [['a', 'b'], told, 0, false]);
  // Also a new start tries it no more, and a longer text of it is the same trouble.
  await taker('kill');
  await taker('start');
  await does('says', 'one', 'long', 'lamp '.repeat(1_300_000));
  await minute();
  assert.deepEqual([held(), trouble(), takers.faults], [['a', 'b'], told, []]);
  await does('says', 'one', 'long', 'The lamps are dim.');
  await minute();
  assert.deepEqual([held(), trouble()], [['a', 'b', 'long'], CALM]);
});

test('a row that grew too long while its shorter text still waited: the shorter one comes, and the longer one is still told', async () => {
  const { does, minute, taker, held, trouble } = await open();
  await taker('unplugs', true);
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await does('says', 'one', 'a', 'ramp '.repeat(1_200_000));
  await minute();
  await taker('unplugs', false);
  await minute();
  assert.deepEqual([held(), trouble()], [['a'], { ...CALM, tooLong: 1 }]);
});

test('a copy that the disk does not give back is read again from T3, each word for the area in which it was said, and what T3 has no more is named', async () => {
  const { does, minute, taker, held, trouble } = await open([['thread', 'one', 'returns'], ['thread', 'two', 'returns']]);
  await taker('unplugs', true);
  await does('says', 'one', 'a', 'The ramps are steep.');
  await does('says', 'two', 'x', 'The doors are open.');
  await minute();
  await does('moves', 'one', 'studio');
  await minute();
  await does('says', 'one', 'b', 'The poster is blue.');
  await minute();
  await taker('spoils');
  await does('deletes', 'two');
  await taker('unplugs', false);
  for (let n = 0; n < 3; n++) await minute();
  assert.deepEqual([held(), held('Studio'), trouble().unread > 0], [['a'], ['b'], true]);
});

test('a thread that the disk does not give back is told, and the others come', async () => {
  const { does, minute, held, trouble, world } = await open([['thread', 'one', 'returns'], ['thread', 'two', 'returns']]);
  await does('says', 'two', 'x', 'The doors are open.');
  await world.pass(1);
  await does('spoils', 'one');
  // It is the newer one, so it is looked at first.
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  assert.deepEqual([held(), trouble().t3.why], [['x'], 'unreadable']);
  await does('spoils', 'one', false);
  await minute();
  assert.deepEqual([held(), trouble()], [['x', 'a'], CALM]);
});

test('a row with which T3 goes on while it is read is not taken, and comes as it is when nobody finishes it', async () => {
  const { world, kestrel, does, minute, held, taker, trouble } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.', { role: 'assistant' });
  await does('says', 'one', 'b', 'Which ones?');
  await taker('slow', true);
  await minute();
  await does('says', 'one', 'a', 'The ramps are steep, and', { role: 'assistant', streaming: true });
  await taker('slow', false);
  await taker('goesOn');
  await minute();
  assert.deepEqual(held(), ['b']);
  await world.pass(HOUR);
  await minute();
  assert.deepEqual([held(), textsOf(kestrel, 'a')], [['b', 'a'], ['The ramps are steep, and']]);
  await taker('unplugs', true);
  await does('says', 'one', 'c', 'The one at the gate.');
  await minute();
  await does('deletes', 'one');
  await taker('spoils');
  await taker('unplugs', false);
  await minute();
  await minute();
  // Only the last message is lost, and the row that says that the thread is deleted.
  assert.equal(trouble().unread, 2);
});

test('a look whose time was over before it saw each thread is no look at all of T3', async () => {
  const { does, minute, held, takers, taker } = await open([['thread', 'one', 'returns'], ['thread', 'two', 'returns']]);
  const { t3 } = takers.note();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await does('says', 'two', 'x', 'The doors are open.');
  await taker('slow', true);
  await minute();
  await minute();
  // The first thread is read, and the time is over. The next look waits at the second one.
  await taker('goesOn');
  await minute();
  assert.deepEqual([held().length, takers.note().t3], [1, t3]);
  await taker('slow', false);
  await taker('goesOn');
  await minute();
  assert.deepEqual([held().toSorted(), takers.note().t3 > t3], [['a', 'x'], true]);
});

test('at the floor the taker lets go of what is in the store and still in T3, then it stops, and goes on when there is room', async () => {
  const { does, minute, taker, held, trouble, takers } = await open();
  await does('says', 'one', 'a', 'The ramps are steep.');
  await minute();
  await taker('room', -10);
  await does('says', 'one', 'b', 'The lamps are dim.');
  await minute();
  assert.deepEqual([held(), trouble()], [['a', 'b'], CALM]);
  await taker('unplugs', true);
  await does('says', 'one', 'c', 'The doors are open.');
  await minute();
  await taker('full', true);
  await does('says', 'one', 'd', 'The floor is wet.');
  await minute();
  assert.equal(trouble().lostFrom, '2026-12-15');
  await taker('full', false);
  await taker('room', 100_000);
  await taker('unplugs', false);
  await minute();
  assert.deepEqual([held(), trouble(), takers.faults], [['a', 'b', 'c', 'd'], CALM, []]);
});

test('a minute in which nothing happens reads no row, however many threads there are', async () => {
  const quiet = async (count: number) => {
    const { minute, takers } = await open(Array.from({ length: count }, (_, n) => ['thread', `t${n}`, 'returns']));
    await minute();
    await minute();
    const steps = takers.steps();
    await minute();
    return takers.steps() - steps;
  };
  assert.equal(await quiet(1), await quiet(9));
});

/** What happens in T3 while the taker is killed at a step of its own, before the step reached the disk or the store or after it. `kills`: the steps beside which that makes a difference. */
async function hour(kill?: { at: number; how: 'before' | 'after' }) {
  const { world, does, minute, taker, takers, held } = await open([]);
  await taker('kill');
  const revived = async () => { if (!takers.lives()) await taker('start'); };
  const then = async () => { await minute(); await revived(); };
  await does('thread', 'one', 'returns');
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) await does('says', 'one', id, `After the audit, ${id}.`);
  await does('says', 'one', 'half', 'The lam', { streaming: true });
  if (!kill) takers.changes();
  if (kill) await taker('kill', kill.at, kill.how);
  await taker('start');
  await revived();
  await then();
  await does('moves', 'one', 'audit');
  await does('says', 'one', 'g', 'Between two.');
  await then();
  await does('moves', 'one', 'studio');
  await then();
  await does('says', 'one', 'half', 'The lamps are dim.');
  await does('says', 'one', 'x', 'The poster is blue.');
  await then();
  const [steps, kills] = [takers.steps(), kill ? [] : [...takers.changes()]];
  await world.pass(5 * MINUTE);
  await revived();
  await minute();
  return { steps, kills, halden: held().toSorted(), studio: held('Studio'), waits: takers.note().waits, trouble: takers.note().trouble, faults: takers.faults };
}
test('killed at any step the taker loses no row, puts none in another area and brings none twice', async () => {
  const { steps, kills, ...whole } = await hour();
  assert.deepEqual(whole, { halden: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'half'], studio: ['x'], waits: 0, trouble: CALM, faults: [] });
  assert.ok(steps > 60 && kills.length > 30);
  for (const death of deathsAt(kills)) {
    const { steps: _, kills: __, ...one } = await hour(death);
    assert.deepEqual({ ...death, ...one }, { ...death, ...whole });
  }
});

test('each beat says of each area up to when nothing that was seen there waits, also after a kill, and how many things the store cannot take', async () => {
  const { world, kestrel, taker, takers, does, minute } = await open();
  const before = takers.note().at;
  assert.deepEqual(takers.note().upTo, { Halden: before, Studio: before });
  await taker('unplugs', true);
  await does('says', 'one', 'asks', 'Who counts the crates?');
  for (let n = 0; n < 3; n++) await minute();
  await taker('kill');
  await taker('start');
  await minute();
  assert.deepEqual(takers.note().upTo, { Halden: before, Studio: takers.note().at });
  await taker('unplugs', false);
  await taker('hears', 'bring', { said: 'failed' }, 9, 'messages/asks');
  for (let n = 0; n < 4; n++) await minute();
  const notes = async (area: string) => ((await kestrel.ask(area, { words: ['forklift'] })).said as { notes: object[] }).notes.filter((one) => 'wait' in one);
  assert.deepEqual([await notes('Halden'), await notes('Studio')], [[{ note: 'left-out', computer: 'kestrel', wait: 1 }], []]);
  await taker('hears', 'bring', { said: 'failed' }, 0, 'messages/asks');
  await world.pass(2 * HOUR);
  assert.deepEqual([await notes('Halden'), takers.note().upTo.Halden, takers.note().at > before], [[], takers.note().at, true]);
});
