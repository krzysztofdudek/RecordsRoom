import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

type Out = { outside: string };
type Answer = { looked?: string; reason?: string; refused?: string; area?: string; upTo?: string; lines: string[]; gaps?: object[]; notes?: object[]; results?: { key: string; id: Out; text: Out }[]; entries?: { key: string; text?: Out }[]; next?: string };
const [MINUTE, HOUR] = [60, 60 * 60];
const CALM = { ofNoArea: [], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0 };
const NOW = THREADS.firstDay;
const user = (id: string, content: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: NOW, text: JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', timestamp: NOW, message: { role: 'user', content } }), ...more });
const LOOKED = 'This does not mean there is nothing.';

/** Kestrel keeps the archive for itself and for mill, and nothing of a T3 is there yet. Both said that they brought everything, unless they are `silent`. */
async function open(silent = false, saved?: Parameters<typeof openWorld>[2]) {
  const world = await openWorld(THREADS, [], saved);
  const kestrel = world.on('kestrel');
  if (!silent) for (const computer of ['kestrel', 'mill']) await kestrel.beat(computer);
  const ask = async (question: object, asks: Parameters<typeof kestrel.ask>[2] = {}, area = 'Halden') => (await kestrel.ask(area, question, { zone: 'Europe/Berlin', ...asks })).said as Answer;
  const find = (word: string, asks?: Parameters<typeof kestrel.ask>[2], area?: string) => ask({ words: [word] }, asks, area);
  return { world, kestrel, ask, find, bring: async (...things: Parameters<typeof kestrel.bring>[0]) => { assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here')); await world.pass(2); } };
}
/** The same with a taker, and a thread of T3 in each of Halden and Studio. */
async function withT3() {
  const at = await open();
  const does = at.kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  for (const project of PROJECTS) await does('t3', 'project', ...project);
  await at.kestrel.taker('start');
  await at.world.pass(MINUTE);
  for (const [thread, project, text] of [['one', 'returns', 'When does the pilot start?'], ['poster', 'studio', 'The poster needs another blue.']]) {
    await does('t3', 'thread', thread, project, 'The pilot');
    await does('t3', 'says', thread, `asks ${thread}`, text);
  }
  await at.world.pass(2 * MINUTE);
  const records = async (thread: string, question: object, zone?: string) => (await at.kestrel.records([{ source: 't3', place: thread }], question, zone)).said as Answer;
  return { ...at, does, records };
}

test('an agent asks in its own area alone, and it is written down which conversation got what', async () => {
  const { kestrel, records } = await withT3();
  const [mine, others] = [await records('one', { words: ['pilot start'] }), await records('one', { words: ['poster'] })];
  assert.deepEqual([mine.area, mine.results!.map(({ id }) => id.outside), others.results], ['Halden', ['messages/asks one'], []]);
  const { key } = mine.results![0]!;
  assert.deepEqual([kestrel.given('Halden', key, 't3/one'), kestrel.given('Halden', key, 't3/poster')], [true, false]);
  assert.deepEqual((await records('poster', { words: ['poster'] })).area, 'Studio');
});

test('the command asks again by itself after late, and says that nobody could look after 25 seconds', async () => {
  const { kestrel, world } = await withT3();
  const asks = async () => kestrel.records([{ source: 't3', place: 'one' }], { words: ['pilot'] });
  await kestrel.hold('reader Halden');
  const slow = await asks();
  await world.pass(12);
  assert.equal(slow.said, undefined);
  await kestrel.release('reader Halden');
  assert.equal((slow.said as unknown as Answer).looked, 'through');
  await kestrel.hold('reader Halden');
  const stuck = await asks();
  await world.pass(24);
  assert.equal(stuck.said, undefined);
  await world.pass(1);
  assert.equal((stuck.said as unknown as Answer).lines[0], `Nobody could look: the archive did not answer in time. Ask the same again, it goes on looking. ${LOOKED}`);
});

test('without a taker nobody could look, and the line says that it is this computer', async () => {
  const { kestrel, records } = await withT3();
  await kestrel.taker('kill');
  assert.deepEqual(await records('one', { words: ['pilot'] }), { looked: 'nobody', reason: 'failed', here: true, lines: [`Nobody could look: Records Room on this computer does not answer. ${LOOKED}`] });
});

test('a conversation in a folder of no area, and one that nobody knows, hears that its area is not known', async () => {
  const { does, world, records } = await withT3();
  await does('t3', 'project', 'garden', '/work/garden', 'Garden');
  await does('t3', 'thread', 'roses', 'garden', 'Roses');
  await does('t3', 'says', 'roses', 'asks roses', 'When do the roses bloom?');
  await world.pass(MINUTE);
  const unknown = { looked: 'nobody', reason: 'area-unknown', lines: [`Nobody could look: it is not known which area this conversation belongs to. The person names its folder on a card. ${LOOKED}`] };
  for (const thread of ['roses', 'nobody']) assert.deepEqual(await records(thread, { words: ['pilot'] }), unknown);
});

test('a taker that has just started says so, until it knows whose a conversation is or that no card names it', async () => {
  const { kestrel, world } = await open();
  const does = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  for (const project of [...PROJECTS, ['garden', '/work/garden', 'Garden']]) await does('t3', 'project', ...project);
  for (const [thread, project] of [['one', 'returns'], ['roses', 'garden']]) await does('t3', 'thread', thread, project, 'The pilot');
  const asks = async (thread: string) => ((await kestrel.records([{ source: 't3', place: thread }], { words: ['pilot'] })).said as Answer).lines[0];
  const [starts, unknown] = [`Nobody could look: Records Room has just started here. Ask the same again in a minute. ${LOOKED}`, `Nobody could look: it is not known which area this conversation belongs to. The person names its folder on a card. ${LOOKED}`];
  await kestrel.taker('start');
  assert.deepEqual([await asks('one'), await asks('roses')], [starts, starts]);
  await world.pass(MINUTE + 1);
  assert.deepEqual([/^Nobody could look/.test((await asks('one'))!), await asks('roses')], [false, unknown]);
  // The cards stood before this start, so nothing has to be waited for. A card that is changed later is no start.
  await kestrel.taker('kill');
  await kestrel.taker('start');
  assert.equal(await asks('roses'), unknown);
  await world.pass(5 * MINUTE);
  await kestrel.card('Garden.json', { area: 1, name: 'Garden', agents_on: ['this computer'], recognise: { folders: ['/work/garden'] } });
  assert.equal(await asks('roses'), unknown);
});

test('a conversation that stands in another area than its taker thought hears so, and no name of an area', async () => {
  const { bring, find, kestrel } = await open();
  await bring(user('one', 'The audit.'), user('two', 'The poster.', { area: 'Studio', place: 'poster' }));
  const conversations = [{ source: 'claude-code', place: 'poster' }];
  const said = await find('audit', { conversations });
  assert.deepEqual(said, { area: 'Halden', looked: 'nobody', reason: 'area-unknown', given: true, lines: [`Nobody could look: this conversation was given to another area. Ask again in two minutes. If this line comes back, this computer may not ask there. ${LOOKED}`] });
  assert.doesNotMatch(said.lines.join(), /Studio|Halden/);
  assert.equal((await find('poster', { conversations }, 'Studio')).results!.length, 1);
  assert.equal(kestrel.given('Halden', 'ke-0', 'claude-code/poster'), false);
});

test('a computer hears nothing of a conversation that another one brought, nor of what is none, wherever they stand', async () => {
  const { kestrel, bring, find } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'], read_by: ['kestrel', 'mill'] });
  await kestrel.allows();
  await kestrel.card('Studio.json', { area: 1, name: 'Studio', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
  await kestrel.allows();
  await bring(user('one', 'The audit.'), user('two', 'The poster.', { area: 'Studio', place: 'poster' }), user('Plan.md', 'The merger.', { area: 'Studio', source: 'workspace', place: 'Merger with Eldmoor' }));
  const asks = async (from: string, source: string, place: string) => (await find('forklift', { from, conversations: [{ source, place }] })).lines;
  const none = await asks('mill', 'claude-code', 'never');
  assert.match(none[0]!, /^Looked /);
  for (const [from, source, place] of [['mill', 'claude-code', 'poster'], ['mill', 'workspace', 'Merger with Eldmoor'], ['kestrel', 'workspace', 'Merger with Eldmoor']] as const) assert.deepEqual(await asks(from, source, place), none, `${from} asks as ${source}/${place}`);
});

test('the store cannot be reached: since when, by the clock of the asker', async () => {
  const { kestrel, world, records } = await withT3();
  await kestrel.taker('unplugs', true);
  await world.pass(3 * MINUTE);
  await kestrel.breaks('refused');
  const { lines, ...said } = await records('one', { words: ['pilot'] });
  assert.deepEqual([said, lines], [{ looked: 'nobody', reason: 'store-away', since: '2026-12-15T08:34:00.000Z' }, [`Nobody could look: the archive cannot be reached since 15 December 2026, 09:34. ${LOOKED}`]]);
});

test('a computer without a key, and one whose key was taken back, hear so', async () => {
  const { kestrel, records } = await withT3();
  await kestrel.takeBack('kestrel');
  const { lines, ...said } = await records('one', { words: ['pilot'] });
  assert.deepEqual([said, lines], [{ looked: 'nobody', reason: 'key-taken-back', at: '2026-12-15T08:33:00.000Z' }, [`Nobody could look: the key of this computer was taken back on 15 December 2026, 09:33. ${LOOKED}`]]);
});

test('nothing goes out before it is written down who got it', async () => {
  const { bring, find, ask, kestrel } = await open();
  await bring(user('one', 'The audit.'));
  const conversations = [{ source: 't3', place: 'scanner' }, { source: 'claude-code', place: 'returns, again' }];
  const { key } = (await find('audit', { conversations })).results![0]!;
  assert.deepEqual(conversations.map(({ source, place }) => kestrel.given('Halden', key, `${source}/${place}`)), [true, true]);
  for (const question of [{ words: ['audit'] }, { read: key }, { read: key, exact: true }]) {
    await kestrel.fill('given', 1);
    assert.deepEqual(await ask(question, { conversations }), { area: 'Halden', looked: 'nobody', reason: 'not-noted', lines: [`Nobody could look: the archive could not write down what it gives to whom, and gives nothing without that. ${LOOKED}`] });
  }
  assert.equal((await find('audit', { conversations })).results!.length, 1);
  await kestrel.fill('given', 1);
  assert.equal((await find('forklift', { conversations })).looked, 'through', 'where nothing goes out nothing is written down');
});

test('a full disk and a writer that ends at each step: the first line has the time of the last thing that is searched, and after an hour it is a part', async () => {
  const { world, kestrel, bring, find } = await open();
  await world.pass(10 * MINUTE);
  await bring(user('one', 'The first audit.'));
  await world.pass(10 * MINUTE);
  await kestrel.fault('writer', 'index', 'always');
  await kestrel.fill('index', 100_000);
  assert.deepEqual((await kestrel.bring([user('two', 'The second audit.')])).said, ['here']);
  const both = async () => { await kestrel.beat(); await kestrel.beat('mill'); return find('audit'); };
  const soon = await both();
  assert.deepEqual([soon.lines[0], soon.gaps, soon.results!.length], ['Looked through Halden up to 15 December 2026, 09:40.', [], 1]);
  await world.pass(59 * MINUTE);
  assert.equal((await both()).looked, 'through');
  await world.pass(2 * MINUTE);
  const later = await both();
  assert.deepEqual([later.lines.slice(0, 2), later.looked, later.gaps], [['Looked at part of Halden, up to 15 December 2026, 09:40.', 'What came since 15 December 2026, 09:50 is not searched yet.'], 'part', [{ reason: 'not-searched-yet', since: '2026-12-15T08:50:02.000Z' }]]);
  const none = await find('forklift');
  assert.equal(none.lines[2], 'Nothing in what could be looked at holds this word: forklift.');
});

test('of what is not searched yet in two weeks the first that came gives the time', async () => {
  const { world, kestrel, bring, find } = await open();
  await bring(user('one', 'The first audit.'));
  await world.pass(10 * MINUTE);
  await kestrel.fault('writer', 'index', 'always');
  await kestrel.fill('index', 100_000);
  await bring(user('old', 'The old audit.', { said: '2026-11-30T09:00:00.000Z' }));
  await world.pass(10 * MINUTE);
  await bring(user('new', 'The new audit.'));
  await world.pass(HOUR);
  for (const computer of ['kestrel', 'mill']) await kestrel.beat(computer);
  assert.deepEqual((await find('audit')).lines.slice(0, 2), ['Looked at part of Halden, up to 15 December 2026, 09:30.', 'What came since 15 December 2026, 09:40 is not searched yet.']);
});

test('once a clock was set back, the first line has a time before everything that is not searched', async () => {
  const { world, kestrel, bring, find } = await open();
  await world.pass(20 * MINUTE);
  await bring(user('one', 'The first audit.'));
  await kestrel.fault('writer', 'index', 'always');
  await kestrel.fill('index', 100_000);
  await kestrel.set('2026-12-15T08:40:00.000Z');
  await bring(user('two', 'The second audit.'));
  for (const computer of ['kestrel', 'mill']) await kestrel.beat(computer);
  const { upTo, results } = await find('audit');
  assert.deepEqual([upTo, results!.map(({ id }) => id.outside)], ['2026-12-15T08:39:59.999Z', ['one']]);
});

test('an index that is gone, a register that is gone and one that is damaged are never read as nothing', async () => {
  const { bring, find, kestrel } = await open();
  await bring(user('one', 'The audit.'), user('two', 'The ledger.'));
  await kestrel.lose('index');
  const none = await find('forklift');
  assert.deepEqual([none.looked, none.reason, none.lines], ['nobody', 'no-index', [`Nobody could look: the index is being made for the first time, 0% is done. ${LOOKED}`]]);
  await kestrel.lose('register');
  assert.deepEqual([(await find('forklift')).reason, (await find('audit')).reason], ['failed', 'failed']);
  // Nothing newer stands there, and still nothing of it was read.
  const old = await open();
  await old.bring(user('old', 'The old audit.', { said: '2026-11-03T09:00:00.000Z' }));
  await old.kestrel.lose('index');
  assert.equal((await old.find('audit')).reason, 'no-index');
});

test('an area into which nothing came yet was looked through once each of its computers said that it brought everything', async () => {
  const { kestrel, find } = await open(true);
  const brought = [{ area: 'Halden', upTo: NOW, waits: 0 }];
  const NOTHING = 'Nothing in what could be looked at holds this word: forklift.';
  const unread = async () => { const { looked, lines } = await find('forklift'); assert.deepEqual([looked, lines.includes(NOTHING)], ['part', true]); return lines.filter((one) => /^(Conversations on|What was said on) /.test(one)); };
  const [KESTREL, MILL] = ['Conversations on kestrel are not read.', 'Conversations on mill are not read.'];
  assert.deepEqual(await unread(), [KESTREL, MILL]);
  await kestrel.beat('kestrel', NOW, CALM, brought);
  assert.deepEqual(await unread(), [MILL]);
  // In its first minute a taker trusts no card yet, so it names no area.
  await kestrel.beat('mill', NOW, CALM, []);
  assert.deepEqual(await unread(), ['What was said on mill is still being read.']);
  await kestrel.beat('mill', NOW, CALM, brought);
  const { looked, results, lines } = await find('forklift');
  assert.deepEqual([looked, results, lines], ['through', [], ['Looked through Halden up to 15 December 2026, 09:30.', 'Nothing here holds this word: forklift.', 'Left out: what commands printed (kept, not searched).']]);
});

test('a store that was started again knows how far each computer had brought everything, and says no more than that until they speak anew', async () => {
  const first = await open();
  await first.bring(user('one', 'The audit.'));
  const { upTo } = await first.find('forklift');
  const silent = await open(true, first.world.saves());
  await silent.world.pass(10 * MINUTE);
  const before = await silent.find('forklift');
  assert.deepEqual([before.looked, before.upTo, (await silent.find('audit')).results!.length], ['through', upTo, 1]);
  for (const computer of ['kestrel', 'mill']) await silent.kestrel.beat(computer);
  const { looked, upTo: now } = await silent.find('forklift');
  assert.deepEqual([looked, now! > upTo!], ['through', true]);
});

test('a computer that is away for weeks is only away, also after a restart of the store, and is whole by itself once it is back', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.beat('mill', NOW, CALM, [{ area: 'Halden', upTo: NOW, waits: 0 }]);
  const beats = async (on: typeof kestrel, computer: string) => { const now = on.now(); await on.beat(computer, now, CALM, [{ area: 'Halden', upTo: now, waits: 0 }]); };
  const kestrels = async () => { await beats(kestrel, 'kestrel'); return find('forklift'); };
  await world.pass(HOUR - 1);
  assert.deepEqual((await kestrels()).notes, []);
  await world.pass(2);
  const gone = 'mill has been away since 15 December 2026, 09:30. What came to it later is not here.';
  assert.deepEqual((await kestrels()).lines, ['Looked through Halden up to 15 December 2026, 10:30.', gone, 'Nothing here holds this word: forklift.', 'Left out: what came to mill since then, what commands printed (kept, not searched).']);
  for (let day = 0; day < 21; day++) await world.pass(24 * HOUR);
  const late = await kestrels();
  assert.deepEqual([late.looked, late.lines[1]], ['through', gone]);
  const again = await open(true, world.saves());
  await beats(again.kestrel, 'kestrel');
  const after = await again.find('forklift');
  assert.deepEqual([after.looked, after.lines[1]], ['through', gone]);
  await beats(again.kestrel, 'mill');
  assert.deepEqual([(await again.find('forklift')).notes], [[]]);
});

test('of a computer that went before it had brought everything, or was never heard, no more is claimed', async () => {
  const { world, kestrel, find } = await open(true);
  const earlier = new Date(Date.parse(kestrel.now()) - 3 * 3_600_000).toISOString();
  await kestrel.beat('mill', kestrel.now(), CALM, [{ area: 'Halden', upTo: earlier, waits: 0 }]);
  const told = async () => { const now = kestrel.now(); await kestrel.beat('kestrel', now, CALM, [{ area: 'Halden', upTo: now, waits: 0 }]); const { looked, lines } = await find('forklift'); return [looked, lines.slice(0, 2)]; };
  await world.pass(48 * HOUR);
  assert.deepEqual(await told(), ['through', ['Looked through Halden up to 17 December 2026, 09:30.', 'mill has been away since 15 December 2026, 09:30. What was said there after 15 December 2026, 06:30 may not all be here.']]);
  const never = await open(true);
  await never.kestrel.beat('mill', NOW, CALM, []);
  await never.world.pass(48 * HOUR);
  const { looked, lines } = await never.find('forklift');
  assert.deepEqual([looked, lines.slice(0, 3)], ['part', ['Looked at part of Halden, up to 15 December 2026, 09:30.', 'Nothing has been heard from kestrel yet. What was said there may not all be here.', 'mill has been away since 15 December 2026, 09:30, before it had brought everything. What was said there may not all be here.']]);
});

test('what a taker says in its beat stands in the answer: what waits there, and that T3 cannot be read', async () => {
  const { kestrel, find } = await open();
  await kestrel.beat('kestrel');
  await kestrel.beat('mill', NOW, { ...CALM, t3: { why: 'changed', since: '2026-12-15T07:40:00.000Z' } }, [{ area: 'Halden', upTo: NOW, waits: 12 }, { area: 'Studio', upTo: NOW, waits: 0 }]);
  const halden = await find('forklift');
  assert.deepEqual([halden.looked, halden.lines.slice(1, 3)], ['part', ['Conversations on mill are not read since 15 December 2026, 08:40. T3 there changed its form.', '12 things wait on mill, because the archive cannot take them yet.']]);
  assert.deepEqual((await find('forklift', {}, 'Studio')).notes, []);
  await kestrel.beat('mill', NOW, CALM, [{ area: 'Halden', upTo: NOW, waits: 0 }]);
  assert.equal((await find('forklift')).looked, 'through');
});

test('a computer whose clock is far off is named also when nothing of it ever came, and one that never joined is not', async () => {
  const { kestrel, find } = await open(true);
  await kestrel.beat('kestrel');
  await kestrel.beat('mill', '2026-12-15T09:17:00.000Z');
  const { looked, lines } = await find('forklift');
  assert.deepEqual([looked, lines.slice(0, 2)], ['part', ['Looked at part of Halden, up to 15 December 2026, 09:30.', 'Nothing has come from mill since 15 December 2026, 09:30, and it should have.']]);
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'finch'], recognise: { folders: ['/work/returns'] } });
  assert.equal((await find('forklift')).looked, 'through');
});

for (const when of ['the index is made again', 'before the index had read it'] as const) {
  test(`a damaged week is named also when the index knows nothing of it: ${when}`, async () => {
    const { world, kestrel, find } = await open();
    await kestrel.bring([user('one', 'The audit.')]);
    if (when === 'the index is made again') await world.pass(2);
    await kestrel.spoil('Halden', 'whole');
    if (when === 'the index is made again') await kestrel.lose('index');
    await kestrel.kill('writer', 'before');
    await kestrel.bring([user('two', 'The ledger.', { said: '2026-12-01T09:00:00.000Z' })]);
    await world.pass(2 * MINUTE);
    const { looked, gaps, lines } = await find('forklift');
    assert.deepEqual([looked, gaps, lines[1]], ['part', [{ reason: 'damaged', week: '2026-12-14' }], 'Part of the week of 14 December 2026 cannot be read.']);
  });
}

test('words that wait because nobody knows whose they are stand in the answers of each area of that computer, until somebody does', async () => {
  const { does, world, records } = await withT3();
  const DOUBT = 'Something said on kestrel waits for the person, because nobody knows whose it is.';
  const told = async () => (await Promise.all(['one', 'poster'].map((thread) => records(thread, { words: ['forklift'] })))).map(({ lines }) => lines.includes(DOUBT));
  assert.deepEqual(await told(), [false, false]);
  await does('t3', 'not', 'busy');
  for (const [text, project] of [['b', 'studio'], ['c', 'returns']]) {
    await does('t3', 'says', 'one', text, 'Count the ramps.', { run: `run ${text}` });
    await world.pass(1);
    await does('t3', 'moves', 'one', project);
    await world.pass(1);
  }
  await does('t3', 'not');
  await world.pass(3 * MINUTE);
  assert.deepEqual(await told(), [true, true]);
});

test('a T3 that is gone from where it was is told with the time of the last look, and the first line stays there', async () => {
  const { does, world, records, kestrel } = await withT3();
  const before = await records('one', { words: ['pilot'] });
  await does('t3', 'not', 'missing');
  await world.pass(2 * HOUR);
  // Where that thread is by now nobody can tell.
  assert.equal((await records('one', { words: ['pilot'] })).reason, 'area-unknown');
  const { looked, gaps, upTo } = (await kestrel.ask('Halden', { words: ['pilot'] })).said as Record<string, unknown>;
  const [gap] = gaps as [{ reason: string; computer: string; since: string }];
  assert.deepEqual([before.looked, looked, gap.reason, gap.computer], ['through', 'part', 't3-unread', 'kestrel']);
  assert.deepEqual([gap.since, upTo], ['2026-12-15T08:33:00.000Z', '2026-12-15T08:33:00.000Z']);
});

test('the time of the first line is that of the computer that is furthest behind, by the clock of the store', async () => {
  const { kestrel, world, find } = await open();
  await world.pass(30 * MINUTE);
  const now = kestrel.now();
  await kestrel.beat('kestrel', now, CALM, [{ area: 'Halden', upTo: now, waits: 0 }]);
  // Its clock is four minutes ahead, and it looked through everything ten minutes ago.
  const at = (minutes: number) => new Date(Date.parse(now) + minutes * 60_000).toISOString();
  await kestrel.beat('mill', at(4), CALM, [{ area: 'Halden', upTo: at(-6), waits: 0 }]);
  assert.equal((await find('forklift')).upTo, at(-10));
  // While something is on its way there, what was known stays.
  await kestrel.beat('mill', at(4), CALM, [{ area: 'Halden', waits: 0 }]);
  assert.equal((await find('forklift')).upTo, at(-10));
});

test('a key of another area, one that never was and one that is gone sound the same', async () => {
  const { bring, ask, find } = await open();
  await bring(user('one', 'The audit.'), user('two', 'The poster.', { area: 'Studio', place: 'poster' }));
  const { key } = (await find('poster', {}, 'Studio')).results![0]!;
  const answers = [];
  for (const read of [key, 'ke-0000000000', 'ke-next-0000000000']) {
    const { about, lines, ...said } = await ask({ read }) as Answer & { about: string };
    answers.push([said, about === read, lines.join().replace(read, 'KEY')]);
  }
  const { about: _, lines, ...next } = await ask({ next: 'ke-next-0000000000' }) as Answer & { about: string };
  assert.deepEqual([...answers, [next, true, lines.join().replace('ke-next-0000000000', 'KEY')]], Array.from({ length: 4 }, () => [{ area: 'Halden', refused: 'no such key' }, true, 'No such key here: KEY.']));
});

test('a file keeps its key when it gets another name, and a new file under the old name has its own', async () => {
  const { world, kestrel, ask } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
  await kestrel.allows();
  const file = async (id: string, text: string) => { assert.deepEqual((await kestrel.bring([{ area: 'Halden', source: 'workspace', place: 'Returns', id, version: text, said: NOW, text }])).said, ['here']); await world.pass(2); };
  const keysOf = async (word: string) => (await ask({ words: [word] })).results!.map(({ key, id }) => [id.outside, key]);
  await file('Plan.md', 'The forklift lands on Monday.');
  const [[, old]] = await keysOf('forklift') as [[string, string]];
  await file('Plan.md', 'The forklift lands on Friday.');
  assert.deepEqual(await keysOf('forklift'), [['Plan.md', old]], 'another text of one file has its key');
  await file('Old plan.md', 'The forklift lands on Friday.');
  await file('Plan.md', 'The harbour is new.');
  const [[, its]] = await keysOf('harbour') as [[string, string]];
  assert.notEqual(its, old);
  const textAt = async (read: string) => (await ask({ read })).entries!.map(({ text }) => text!.outside);
  assert.deepEqual([await textAt(old), await textAt(its)], [['The forklift lands on Friday.'], ['The harbour is new.']]);
});

test('nobody works out a key from the place of its thing: another archive has another one for it', async () => {
  const keyIn = async (seed: string) => {
    const kestrel = (await openWorld({ ...THREADS, seed })).on('kestrel');
    await kestrel.bring([user('one', 'The audit.')]);
    return kestrel.held('Halden')[0]!.key!;
  };
  const [one, other] = [await keyIn('one'), await keyIn('other')];
  assert.deepEqual([one.slice(0, 3), other.slice(0, 3), one === other], ['ke-', 'ke-', false]);
});

test('a key stays the same when the register is made again, and when the same line is brought by another computer', async () => {
  const { bring, find, kestrel, world } = await open();
  await bring(user('one', 'The audit.'));
  const { key } = (await find('audit')).results![0]!;
  await kestrel.lose('register');
  await kestrel.kill('writer', 'before');
  await kestrel.bring([user('two', 'The ledger.')]);
  await kestrel.bring([user('one', 'The audit.')], 'mill');
  await world.pass(60);
  assert.deepEqual((await find('audit')).results!.map((one) => one.key), [key]);
});

test('yesterday is the asker\'s, wherever the store is', async () => {
  const { bring, ask } = await open();
  // 00:30 on 15 December in Halden, and still 14 December by the clock of the archive.
  await bring(user('night', 'The audit.', { said: '2026-12-14T23:30:00.000Z' }), user('evening', 'The audit.', { said: '2026-12-14T21:30:00.000Z' }));
  const on = async (day: string, zone: string) => (await ask({ words: ['audit'], day }, { zone, day: '2026-12-15' })).results!.map(({ id }) => id.outside).toSorted();
  assert.deepEqual([await on('yesterday', 'Europe/Berlin'), await on('today', 'Europe/Berlin'), await on('yesterday', 'UTC'), await on('today', 'UTC')], [['evening'], ['night'], ['evening', 'night'], []]);
});

test('whoever hears late may ask the same again within two minutes, and gets what was found meanwhile', async () => {
  const { bring, find, world, kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', read_by: ['mill'], agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await bring(user('one', 'The audit.'));
  await kestrel.hold('reader Halden');
  const slow = await kestrel.ask('Halden', { words: ['audit'] });
  await world.pass(5);
  assert.equal(slow.said, 'late');
  await kestrel.release('reader Halden');
  await kestrel.hold('reader Halden');
  await world.pass(60);
  const other = await kestrel.ask('Halden', { words: ['audit'] }, { from: 'mill' });
  assert.equal(other.said, undefined, 'the reader stands still, and what was found before is for nobody else');
  const again = (await kestrel.ask('Halden', { words: ['audit'] })).said as Answer;
  assert.equal(again.results?.length, 1);
  await kestrel.release('reader Halden');
  assert.equal((await find('audit')).results!.length, 1);
});
