import assert from 'node:assert/strict';
import test from 'node:test';
import type { Computer } from '../../sim/computer.ts';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { placeOf } from '../../src/store/search/domain/entry.ts';
import { behind, type Index, type Vectors } from '../../src/store/search/offers.ts';

type Result = { id: { outside: string }; by?: string; without: string[] };
type Found = { looked: string; results: Result[]; gaps: { reason: string }[]; notes: { note: string }[]; lines: string[] };
type Opened = { code: number; shown: string[] };

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const PASS = 'the passphrase';
const ASKS = 'Passphrase for kestrel:';
const YES = ['', 'Type the passphrase again to say yes, or press Enter to leave it:', ASKS];
const user = (id: string, content: string, more: { said?: string; area?: string; place?: string } = {}) => {
  const { said = '2026-12-15T08:00:00.000Z', area = 'Halden', place = 'returns' } = more;
  return { area, source: 'claude-code', place, id, version: '1', said, text: JSON.stringify({ type: 'user', uuid: id, sessionId: place, timestamp: said, message: { role: 'user', content } }) };
};
const card = (name: string) => ({ area: 1, name, agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });

const open = async (model: Computer['model'] = {}, more: object = {}) => {
  const { kestrel: laptop } = LAPTOP.computers;
  const world = await openWorld({ ...LAPTOP, ...more, computers: { kestrel: { ...laptop!, model } } });
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', card('Halden'));
  await kestrel.allows();
  await kestrel.beat();
  return {
    world, kestrel, model: kestrel.model!,
    bring: async (...things: ReturnType<typeof user>[]) => { assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here')); },
    find: async (words: string, more: object = {}, area = 'Halden') => {
      await kestrel.beat();
      return (await kestrel.ask(area, { words: words.split(' '), ...more }, { zone: 'Europe/Berlin' })).said as Found;
    },
    opens: async (word: string, typed: string[], from?: string) => (await kestrel.opens(word, typed, from ? { from } : {})).said as Opened,
  };
};
const ids = ({ results }: Found) => results.map(({ id, by }) => by ? `${id.outside} by ${by}` : id.outside);
/** What stands behind the first line about where it looked. */
const said = ({ looked, gaps, notes, lines }: Found) => [looked, gaps.map(({ reason }) => reason).concat(notes.map(({ note }) => note)), lines[1]];
const counted = (texts: { what: string; texts: string[] }[]) => texts.flatMap(({ what, texts }) => what === 'counting' ? texts : []);

test('what is close in meaning is found beside what has the words, once all of it is counted, and nothing is fetched before there is something to count', async () => {
  const { world, bring, find, model } = await open();
  await world.pass(HOUR);
  assert.deepEqual([model.fetched, model.asked], [0, []]);
  await bring(user('one', 'The forklift waits at the gate.'), user('two', 'A crate stands on the quay.'), user('three', 'The pallet truck waits at the gate.'));
  await world.pass(1);
  assert.deepEqual(said(await find('forklift')), ['part', ['meaning-behind'], 'Searched by words alone: nothing is counted by meaning yet.']);
  await world.pass(MINUTE);
  const found = await find('forklift');
  assert.deepEqual([ids(found).slice(0, 2), found.looked, found.gaps, found.notes, model.fetched], [['one', 'three by meaning'], 'through', [], [], 1]);
  assert.match(found.lines.find((line) => line.startsWith('2. ')) ?? '', /^2\. by meaning · conversation with Claude Code · /);
  assert.deepEqual(counted(model.asked).toSorted(), ['A crate stands on the quay.', 'The forklift waits at the gate.', 'The pallet truck waits at the gate.']);
});
test('when no text has the words, what is the closest in meaning stands there and says so', async () => {
  const { world, bring, find } = await open({ isHere: true });
  await bring(user('one', 'The pallet truck waits at the gate.'));
  await world.pass(MINUTE);
  const found = await find('forklift');
  assert.deepEqual([ids(found), found.looked], [['one by meaning'], 'through']);
  assert.ok(found.lines.includes('Nothing here holds this word: forklift. What follows is the closest in meaning, and may be about something else.'), found.lines.join('\n'));
});
test('who asks by words alone gets that, and the model hears nothing of it', async () => {
  const { world, bring, find, model } = await open({ isHere: true });
  await bring(user('one', 'The pallet truck waits.'), user('two', 'The forklift waits.'));
  await world.pass(MINUTE);
  const before = model.asked.length;
  assert.deepEqual([ids(await find('forklift', { by: 'words' })), model.asked.length], [['two'], before]);
  await find('forklift', { question: 'Which truck waits?' });
  assert.deepEqual(model.asked.at(-1), { what: 'question', texts: ['Which truck waits?'] });
});
test('a release without a program for it says nothing of meaning', async () => {
  const world = await openWorld(LAPTOP);
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', card('Halden'));
  await kestrel.allows();
  await kestrel.beat();
  await kestrel.bring([user('one', 'The forklift waits.')]);
  await world.pass(MINUTE);
  const found = (await kestrel.ask('Halden', { words: ['forklift'] })).said as Found;
  assert.deepEqual([found.looked, found.gaps, found.notes], ['through', [], []]);
  assert.deepEqual((await kestrel.opens('open meaning off', [PASS])).said, { code: 1, shown: [ASKS, 'The release on kestrel has no search by meaning, and nothing was changed.'] });
});

test('after a step of counting it rests as long as the step took', async () => {
  const { world, kestrel, bring, model } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  await kestrel.hold('model');
  await bring(user('two', 'The crate waits.'));
  await world.pass(MINUTE);
  await bring(user('three', 'The pallet waits.'));
  await kestrel.release('model');
  await world.pass(30);
  assert.deepEqual(counted(model.asked), ['The forklift waits.', 'The crate waits.']);
  await world.pass(MINUTE);
  assert.deepEqual(counted(model.asked), ['The forklift waits.', 'The crate waits.', 'The pallet waits.']);
});

test('a model that does not answer within three seconds holds no answer back', async () => {
  const { world, kestrel, bring, find } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  await kestrel.hold('model');
  const asks = await kestrel.ask('Halden', { words: ['forklift'] });
  await world.pass(2);
  assert.equal(asks.said, undefined);
  await world.pass(1);
  assert.deepEqual(said(asks.said as unknown as Found), ['part', ['meaning-broken'], 'Searched by words alone: search by meaning does not answer.']);
  await kestrel.release('model');
  assert.equal((await find('forklift')).looked, 'through');
  await kestrel.changesModel({ isAway: true });
  assert.deepEqual(said(await find('forklift')), ['part', ['meaning-broken'], 'Searched by words alone: search by meaning does not answer.']);
});
test('what came more than an hour ago and is not counted is named by where the counting is', async () => {
  const { world, kestrel, bring, find } = await open({ isHere: true });
  await bring(user('old', 'The forklift came.', { said: '2026-11-03T08:00:00.000Z' }), user('new', 'The forklift went.', { said: '2026-12-03T08:00:00.000Z' }));
  await world.pass(MINUTE);
  await kestrel.changesModel({ isAway: true });
  await bring(user('later', 'The forklift is back.', { said: '2026-12-10T08:00:00.000Z' }), user('oldest', 'The forklift was ordered.', { said: '2026-10-03T08:00:00.000Z' }));
  await world.pass(MINUTE);
  await kestrel.changesModel({ isAway: false });
  assert.deepEqual((await find('forklift')).gaps, [], 'within the hour nobody is told');
  await kestrel.changesModel({ isAway: true });
  await world.pass(HOUR + MINUTE);
  await kestrel.changesModel({ isAway: false });
  const found = await find('forklift');
  assert.deepEqual([found.looked, found.lines.slice(1, 3)], ['part', ['By meaning only up to 3 December 2026. What came later was searched by words alone.', 'By meaning only from 3 November 2026 on. What is older was searched by words alone.']]);
  await world.pass(10 * MINUTE);
  assert.equal((await find('forklift')).looked, 'through');
});
test('with hours for it texts are counted then alone, and what waits for them leaves nothing out', async () => {
  // It is 09:30 in the zone of the store.
  const { world, bring, find, opens, model } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.', { said: '2026-12-15T05:00:00.000Z' }));
  await world.pass(MINUTE);
  assert.deepEqual(await opens('open meaning from 19:00 to 07:00', [PASS, PASS]), { code: 0, shown: [ASKS, 'kestrel searches by meaning at any hour. For that it counts each text once, from 19:00 to 07:00, behind all other work.', ...YES, 'kestrel counts from 19:00 to 07:00 from now on.'] });
  await bring(user('two', 'The pallet truck waits.'));
  await world.pass(2 * HOUR);
  assert.deepEqual(counted(model.asked), ['The forklift waits.']);
  const found = await find('forklift');
  assert.deepEqual(said(found), ['through', ['meaning-hours'], 'By meaning only up to 15 December 2026, 07:00. What came later is counted from 19:00 on, and was searched by words alone.']);
  await world.pass(9 * HOUR);
  const later = await find('forklift');
  assert.deepEqual([ids(later), later.notes], [['one', 'two by meaning'], []]);
});

test('switched off it ends its programs, each answer says so, and what is counted goes on from there', async () => {
  const { world, bring, find, opens, model } = await open({ isHere: true });
  await bring(user('one', 'The pallet truck waits.'));
  await world.pass(MINUTE);
  assert.deepEqual(await opens('open meaning off', [PASS, PASS]), { code: 0, shown: [ASKS, 'The search by meaning ends, and gives back its memory, about 1.5 GB.', '  Stays           what was counted, and the model. It goes on from there with: records open meaning on', '  From then on    each question is searched by words alone, and the answer says so.', ...YES, 'The search by meaning is switched off.'] });
  const [ends, asked] = [model.ends, model.asked.length];
  await bring(user('two', 'The forklift waits.'));
  await world.pass(HOUR);
  assert.deepEqual([ends, model.asked.length], [1, asked]);
  const off = await find('forklift');
  assert.deepEqual([ids(off), said(off)], [['two'], ['through', ['meaning-off'], 'Searched by words alone: search by meaning is switched off.']]);
  assert.deepEqual((await opens('open meaning on', [PASS, PASS])).shown.slice(-1), ['The search by meaning is switched on.']);
  await world.pass(MINUTE);
  assert.deepEqual([ids(await find('forklift')), counted(model.asked)], [['two', 'one by meaning'], ['The pallet truck waits.', 'The forklift waits.']]);
});
test('whoever leaves the yes out has changed nothing, and an agent cannot say it', async () => {
  const { world, bring, find, opens, kestrel } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  assert.deepEqual([(await opens('open meaning off', [PASS, ''])).code, (await find('forklift')).notes], [0, []]);
  const { shown } = (await kestrel.opens('open meaning from 19:00 to 07:00', undefined as never)).said as Opened;
  assert.deepEqual(shown, ['A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records open meaning from 19:00 to 07:00']);
  for (const typed of ['open meaning', 'open meaning of', 'open meaning from 19:00', 'open meaning from 19:00 to 25:00', 'open meaning from 19:00 to 19:00', 'open meaning off now']) assert.equal((await opens(typed, [PASS, PASS])).code, 2, typed);
});

test('a model that does not come is tried again each hour, the state says since when, and a file of the person takes its place', async () => {
  const { world, bring, find, opens, model, kestrel } = await open({ published: 'away', files: { '/ada/bge-m3.gguf': 'here', '/ada/notes.gguf': 'another' } });
  await bring(user('one', 'The pallet truck waits.'));
  await world.pass(3 * HOUR);
  assert.ok(model.fetched >= 3 && model.fetched <= 5, `${model.fetched}`);
  const state = await opens('open', [PASS]);
  assert.ok(state.shown.includes('The model for the search by meaning has not come from Hugging Face since today, 09:30. kestrel tries again each hour. With a file of your own: records open meaning on <file>'), state.shown.join('\n'));
  const whole = 'daec91ffb5dd0c27411bd71f29932917c49cf529a641d0168496c3a501e3062c';
  assert.deepEqual((await opens('open meaning on /ada/notes.gguf', [PASS, PASS])).shown.slice(-1), [`/ada/notes.gguf is not the file that this release needs, and nothing was changed. It needs bge-m3 as F16, with the checksum ${whole}`]);
  assert.deepEqual((await opens('open meaning on /ada/none.gguf', [PASS, PASS])).shown.slice(-1), ['/ada/none.gguf cannot be read on kestrel, and nothing was changed.']);
  await kestrel.joins('mill');
  assert.deepEqual((await opens('open meaning on /ada/bge-m3.gguf', [PASS], 'mill')).shown.slice(-1), ['Only kestrel takes a file for the search by meaning. Type it there.']);
  assert.deepEqual(await opens('open meaning on /ada/bge-m3.gguf', [PASS, PASS]), { code: 0, shown: [ASKS, 'kestrel searches by meaning at any hour. For that it counts each text once, at any hour, behind all other work.', '  Copied          the model, 1.2 GB, from /ada/bge-m3.gguf', ...YES, 'The search by meaning is switched on.'] });
  await world.pass(MINUTE);
  assert.deepEqual([ids(await find('forklift')), (await opens('open', [PASS])).shown.some((line) => line.includes('Hugging Face'))], [['one by meaning'], false]);
});
test('before the model is there the yes tells where it comes from, and switched off first nothing is fetched', async () => {
  const { world, bring, opens, model } = await open();
  await opens('open meaning off', [PASS, PASS]);
  await bring(user('one', 'The forklift waits.'));
  await world.pass(2 * HOUR);
  assert.equal(model.fetched, 0);
  assert.deepEqual((await opens('open meaning on', [PASS, ''])).shown.slice(1, 4), ['kestrel searches by meaning at any hour. For that it counts each text once, at any hour, behind all other work.', '  Fetched         the model, 1.2 GB, once, from Hugging Face. Nothing of yours goes there, but it sees the address of kestrel.', '                  With a file of your own instead: records open meaning on <file>']);
  assert.equal(model.fetched, 0);
});
test('on the first day the person hears of the model before it is fetched', async () => {
  const { kestrel: laptop } = LAPTOP.computers;
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { ...laptop!, isNew: true, model: {} } } });
  const { shown } = (await world.on('kestrel').opens('open', ['crate on the quay'])).said as Opened;
  assert.deepEqual(shown.slice(-3), ['It begins now, the latest conversations first.', 'Once all of it is found by words, the search by meaning fetches its model from Hugging Face, 1.2 GB, once.', 'Nothing of yours goes there, but it sees the address of kestrel. Without it: records open meaning off']);
});

test('the counting stops before the disk gets short, and the search by words goes on', async () => {
  const { world, bring, find, kestrel, model } = await open({ isHere: true });
  const GB = 1_000_000_000;
  await kestrel.storeHas(10 * GB + GB - 1);
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  assert.deepEqual([counted(model.asked), ids(await find('forklift', { by: 'words' }))], [[], ['one']]);
  await kestrel.storeHas(10 * GB + GB);
  await world.pass(HOUR);
  assert.deepEqual(counted(model.asked), ['The forklift waits.']);
});
test('nothing is fetched where the file would not fit', async () => {
  const { world, bring, kestrel, model } = await open();
  await kestrel.storeHas(11_100_000_000);
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  assert.equal(model.fetched, 0);
  await kestrel.storeHas();
  await world.pass(HOUR);
  assert.equal(model.fetched, 1);
});
test('the latest is counted first, an equal text once, and none of what an agent says it will do next', async () => {
  const { world, bring, kestrel, model } = await open({ isHere: true });
  const agent = (id: string, text: string) => ({ ...user(id, ''), text: JSON.stringify({ type: 'assistant', uuid: id, sessionId: 'returns', timestamp: '2026-12-15T08:00:00.000Z', message: { role: 'assistant', content: [{ type: 'text', text }] } }) });
  const long = 'The scanners land on 18 January, and until then the forklift stays where it is, at the gate.';
  await bring(...Array.from({ length: 6 }, (_, n) => user(`${n}`, `Crate ${n}.`, { said: `2026-12-0${n + 1}T08:00:00.000Z` })), user('again', 'Crate 5.', { said: '2026-11-03T08:00:00.000Z' }), agent('short', 'I look at the gate now.'), agent('long', long));
  await world.pass(MINUTE);
  assert.deepEqual(counted(model.asked), [long, 'Crate 5.', 'Crate 4.', 'Crate 3.', 'Crate 2.', 'Crate 1.', 'Crate 0.']);
  assert.equal(kestrel.vectors('Halden')!.size, 3);
});
test('the rows of an area answer for that area alone, and an equal text is counted in each', async () => {
  const { world, bring, find, kestrel, model } = await open({ isHere: true });
  await kestrel.card('Studio.json', card('Studio'));
  await kestrel.allows();
  await kestrel.beat();
  await bring(user('one', 'The pallet truck waits.'), user('two', 'The pallet truck waits.', { area: 'Studio', place: 'layout' }), user('three', 'The loader is hired.', { area: 'Studio', place: 'layout' }));
  await world.pass(MINUTE);
  assert.deepEqual([ids(await find('forklift')), ids(await find('forklift', {}, 'Studio')).toSorted()], [['one by meaning'], ['three by meaning', 'two by meaning']]);
  assert.equal(counted(model.asked).filter((text) => text === 'The pallet truck waits.').length, 2);
});
test('a filter holds for what is close in meaning too', async () => {
  const { world, bring, find, kestrel } = await open({ isHere: true });
  await bring(user('old', 'The pallet truck waits.', { said: '2026-11-03T08:00:00.000Z' }), user('new', 'The loader waits.', { said: '2026-12-10T08:00:00.000Z' }));
  await world.pass(MINUTE);
  assert.deepEqual([ids(await find('forklift', { from: '2026-12-01' })), ids(await find('forklift', { to: '2026-12-01' }))], [['new by meaning'], ['old by meaning']]);
  assert.deepEqual([ids(await find('forklift', { computer: 'kestrel' })), ids(await find('forklift', { computer: 'mill' }))], [['new by meaning', 'old by meaning'], []]);
  const inUtc = (await kestrel.ask('Halden', { words: ['forklift'], to: '2026-12-01' })).said as Found;
  assert.deepEqual(ids(inUtc), ['old by meaning']);
});
test('of a long document the part is shown that is close in meaning', async () => {
  const { world, bring, find } = await open({ isHere: true });
  const text = `${'The scanners land on 18 January. '.repeat(46)}The pallet truck waits at the gate.`;
  await bring({ area: 'Halden', source: 'workspace', place: 'Returns', id: 'Plan.md', version: text, said: '2026-12-15T08:00:00.000Z', text } as ReturnType<typeof user>);
  await world.pass(MINUTE);
  const [plan] = (await find('forklift')).results as (Result & { text: { outside: string }; before?: true })[];
  assert.deepEqual([plan?.by, plan?.before, plan?.text.outside.includes('pallet truck')], ['meaning', true, true]);
});
test('what is deleted loses its numbers, also while the search by meaning is switched off', async () => {
  const { world, bring, find, opens, kestrel } = await open({ isHere: true });
  await bring(user('one', 'The pallet truck waits.'), user('two', 'The loader waits.'));
  await world.pass(MINUTE);
  await opens('open meaning off', [PASS, PASS]);
  const [first] = kestrel.held('Halden').filter(({ id }) => id === 'one');
  await kestrel.forget('Halden', [first!.number]);
  await bring(user('three', 'The gate is shut.'));
  await world.pass(MINUTE);
  const weeks = [...kestrel.vectors('Halden')!.values()];
  assert.deepEqual([weeks.flatMap(({ places }) => [...places.keys()]).length, weeks.flatMap(({ texts }) => [...texts.values()]).filter(({ row }) => row).length, weeks.some(({ remains }) => remains)], [2, 1, false]);
  await opens('open meaning on', [PASS, PASS]);
  await world.pass(MINUTE);
  assert.deepEqual(ids(await find('forklift')).slice(0, 1), ['two by meaning']);
});
test('a week that is damaged is said, and is counted again', async () => {
  const { world, bring, find, kestrel, model } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  for (const week of kestrel.vectors('Halden')!.values()) week.damaged = true;
  assert.deepEqual(said(await find('forklift')), ['part', ['meaning-broken'], 'Searched by words alone: search by meaning does not answer.']);
  await bring(user('two', 'The gate is shut.'));
  await world.pass(MINUTE);
  assert.deepEqual([(await find('forklift')).looked, counted(model.asked).length], ['through', 3]);
});
test('the counting waits while a copy is being made', async () => {
  const { world, bring, kestrel, model } = await open({ isHere: true, isAway: true });
  await bring(user('one', 'The forklift waits.'));
  // A model that is away is asked again every five minutes, and the store asks each hour whether a copy is due.
  await world.pass(59 * MINUTE);
  await kestrel.changesModel({ isAway: false });
  await kestrel.hold('writer');
  await world.pass(2 * MINUTE);
  const before = model.asked.length;
  await kestrel.release('writer');
  assert.equal(model.asked.length, before);
  await world.pass(MINUTE);
  assert.deepEqual(model.asked.slice(before), [{ what: 'counting', texts: ['The forklift waits.'] }]);
});

/** The lines of one block of the state. */
const block = (shown: string[], head: string) => shown.slice(shown.indexOf(head), shown.indexOf('', shown.indexOf(head)));

test('the state says how far both searches have come, and what still waits for the one by meaning', async () => {
  const { world, kestrel, bring, opens } = await open({ isHere: true });
  const search = async () => block((await opens('open', [PASS])).shown, 'SEARCH');
  await bring(user('one', 'The forklift waits.', { said: '2026-11-03T08:00:00.000Z' }));
  assert.deepEqual(await search(), ['SEARCH', '  by words: nothing yet · by meaning: nothing yet']);
  await world.pass(MINUTE);
  assert.deepEqual(await search(), ['SEARCH', '  by words up to today, 09:31 · by meaning up to today, 09:31']);
  await kestrel.changesModel({ isAway: true });
  await bring(user('older', 'The forklift was ordered.', { said: '2026-10-03T08:00:00.000Z' }));
  await world.pass(MINUTE);
  assert.deepEqual(await search(), ['SEARCH', '  by words up to today, 09:32 · by meaning up to today, 09:32', '  What was said before 3 November, 09:00, still waits to be counted by meaning.']);
  for (const week of kestrel.vectors('Halden')!.values()) week.shut = true;
  assert.deepEqual(await search(), ['SEARCH', '  by words up to today, 09:32 · by meaning: does not answer']);
  await opens('open meaning off', [PASS, PASS]);
  assert.deepEqual(await search(), ['SEARCH', '  by words up to today, 09:32 · by meaning: switched off']);
});
test('a release without a program for meaning shows in the state how far the words have come, and no more', async () => {
  const world = await openWorld(LAPTOP);
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', card('Halden'));
  await kestrel.allows();
  await kestrel.beat();
  await kestrel.bring([user('one', 'The forklift waits.')]);
  await world.pass(MINUTE);
  const { shown } = (await kestrel.opens('open', [PASS])).said as Opened;
  assert.deepEqual(block(shown, 'SEARCH'), ['SEARCH', '  by words up to today, 09:31']);
});
test('vectors that cannot be opened hold back no result by words, and the answer says that meaning does not answer', async () => {
  const { world, kestrel, bring, find } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'));
  await world.pass(MINUTE);
  for (const week of kestrel.vectors('Halden')!.values()) week.shut = true;
  const found = await find('forklift');
  assert.deepEqual([ids(found), said(found)], [['one'], ['part', ['meaning-broken'], 'Searched by words alone: search by meaning does not answer.']]);
});
test('a week with more places than a call takes arguments is held against what is counted', async () => {
  const places = Array.from({ length: 200_000 }, (_, n) => placeOf(Date.parse('2026-12-15T08:00:00.000Z'), n));
  const index: Index = { look: async (work) => work({ weeks: () => ({ '2026-12-14': { places: places.length, sum: 1 } }), places: () => places } as unknown as Parameters<typeof work>[0]) };
  const none = { marks: async () => ({}), placesOf: async () => [], countedAfter: async () => undefined, waitsBefore: async () => undefined } as unknown as Vectors;
  assert.deepEqual(await behind(index, none, '2026-12-16T00:00:00.000Z', '2026-12-16T00:00:00.000Z'), { none: true });
});
test('after a deletion in a later week, what comes for an earlier one is still counted', async () => {
  const { world, kestrel, bring, model } = await open({ isHere: true });
  await bring(user('one', 'The forklift waits.'), user('two', 'The loader waits.'));
  await world.pass(MINUTE);
  const [first] = kestrel.held('Halden').filter(({ id }) => id === 'one');
  await kestrel.forget('Halden', [first!.number]);
  await bring(user('earlier', 'The crate waits.', { said: '2026-11-03T08:00:00.000Z' }));
  await world.pass(MINUTE);
  assert.ok(counted(model.asked).includes('The crate waits.'));
});
test('vectors that cannot be opened stop the counting of their area, and the writer goes on with the others', async () => {
  const { world, kestrel, bring, model } = await open({ isHere: true });
  await kestrel.card('Studio.json', card('Studio'));
  await kestrel.allows();
  await kestrel.beat();
  const studio = { area: 'Studio', place: 'layout' };
  await bring(user('one', 'The forklift waits.'), user('two', 'The poster is blue.', studio));
  await world.pass(MINUTE);
  for (const week of kestrel.vectors('Halden')!.values()) week.shut = true;
  await bring(user('three', 'The poster waits.', studio));
  await world.pass(MINUTE);
  assert.ok(counted(model.asked).includes('The poster waits.'));
});
test('before-you-ask finds by meaning too, under its second heading', async () => {
  const { world, kestrel, bring } = await open({ isHere: true });
  await bring(user('one', 'The pallet truck waits at the gate.'));
  await world.pass(MINUTE);
  await kestrel.beat();
  const found = (await kestrel.ask('Halden', { before: 'Does the forklift wait?', words: ['forklift', 'ramp'] }, { zone: 'Europe/Berlin' })).said as Found & { first: Result[]; closest: Result[] };
  assert.deepEqual([found.first, found.closest.map(({ id, by }) => [id.outside, by]), found.looked], [[], [['one', 'meaning']], 'through']);
});
