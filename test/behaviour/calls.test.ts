import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld, type Move } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { sumOf } from '../../src/taker/bringing/offers.ts';
import saved from '../saved-messages/1.json' with { type: 'json' };

const open = async () => {
  const world = await openWorld(LAPTOP);
  return { world, kestrel: world.on('kestrel') };
};
type Kestrel = Awaited<ReturnType<typeof open>>['kestrel'];
const note = (id: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text: `After the audit, ${id}.`, ...more });
const texts = (kestrel: Kestrel, area = 'Halden') => kestrel.held(area).map((one) => one.text);
const here = (...areas: string[]) => ({ said: 'taken', things: areas.map((area) => ({ said: 'here', area })) });
/** What a beat hears of the nightly copy before any night. */
const NO_NIGHT = { safe: { begun: 0, gap: '' } };
const HEARD = { said: 'heard', ...NO_NIGHT };
/** What a beat hears that says how far the areas are: kestrel may bring all of its own into both of them, and read both. */
const OPENS = { opens: { brings: ['Halden', 'Studio'].map((area) => ({ area, kinds: ['claude-code', 'codex', 'copilot', 't3', 'documents', 'collection', 'front-desk'] })), reads: ['Halden', 'Studio'] } };
const FIRST = { said: 'beat-first' };
const NOW = LAPTOP.firstDay;
const message = (fields: object) => JSON.stringify(fields);
const BEAT = message({ now: NOW });
/** What one line of this computer hears, one message after the other. */
async function says(kestrel: Kestrel, all: [string, string][], from = 'kestrel') {
  const knock = kestrel.knocks();
  await kestrel.knock(1, from);
  const heard = [];
  for (const [path, text] of all) heard.push((await kestrel.say(knock, path, text)).said);
  return heard as ({ said: unknown; last: boolean } | null)[];
}
const saying = async (...given: Parameters<typeof says>) => (await says(...given)).map((one) => one?.said);

test('the saved messages of each version are answered as they were', async () => {
  const { kestrel } = await open();
  const all = Object.entries(saved);
  // The saved answers stay as the release before gave them. A taker of it leaves out the field that a beat has since.
  assert.deepEqual(await saying(kestrel, all.map(([path, { text }]) => [path, JSON.stringify(text)])), all.map(([path, { answer }]) => path === '/1/beat' ? { ...answer, ...NO_NIGHT } : answer));
});

test('a delivery that is sent twice is here twice and stands once', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  assert.deepEqual([(await kestrel.send([note('one')])).said, (await kestrel.send([note('one')])).said], [here('Halden'), here('Halden')]);
  assert.equal(texts(kestrel).length, 1);
});

test('an answer that got lost costs nothing: the same delivery is here on the next line, and stands once', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.breaks('after');
  assert.deepEqual([(await kestrel.send([note('one')])).said, texts(kestrel).length], [{ said: 'away' }, 1]);
  assert.deepEqual([(await kestrel.send([note('one')])).said, (await kestrel.beat()).said, (await kestrel.send([note('one')])).said], [FIRST, { ...HEARD, ...OPENS }, here('Halden')]);
  assert.equal(texts(kestrel).length, 1);
});

test('a delivery that broke in the middle leaves nothing', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.breaks('before');
  assert.deepEqual([(await kestrel.send([note('one')])).said, texts(kestrel), kestrel.log], [{ said: 'away' }, [], []]);
});

test('here is said only for what is on the disk', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.fill('records', 9);
  assert.deepEqual([(await kestrel.send([note('one')])).said, texts(kestrel)], [{ said: 'taken', things: [{ said: 'failed' }] }, []]);
});

test('what still arrives on an old line is not taken, so a late copy of an older text is not the newest of its file', async () => {
  const { world, kestrel } = await open();
  const plan = (day: string) => note('Plan.md', { source: 'documents', place: 'Returns', version: day, text: `The scanners land on ${day}.` });
  await kestrel.beat();
  await kestrel.breaks('lost');
  const late = await kestrel.send([plan('18 January')]);
  await world.pass(120);
  assert.deepEqual(late.said, { said: 'away' });
  await kestrel.beat();
  await kestrel.send([plan('18 January')]);
  await kestrel.send([plan('11 January')]);
  await kestrel.arrive();
  assert.deepEqual(texts(kestrel), ['The scanners land on 18 January.', 'The scanners land on 11 January.']);
});

test('a beat that arrives late on an old line changes nothing for the new one', async () => {
  const { world, kestrel } = await open();
  await kestrel.breaks('lost');
  await kestrel.beat('kestrel', '2026-12-14T08:30:00.000Z');
  await world.pass(120);
  await kestrel.beat();
  await kestrel.arrive();
  assert.deepEqual((await kestrel.send([note('one')])).said, here('Halden'));
});

test('a line that has not said the time brings nothing, and neither does the older of two', async () => {
  const { kestrel } = await open();
  await kestrel.knock(3, 'kestrel');
  const bring = message({ things: [note('one')] });
  const say = async (knock: number, path: string, text: string) => (await kestrel.say(knock, path, text)).said;
  assert.deepEqual(await say(0, '/1/bring', bring), { said: FIRST, last: false });
  assert.deepEqual(await say(1, '/1/beat', BEAT), { said: HEARD, last: false });
  assert.deepEqual(await say(0, '/1/beat', BEAT), { said: FIRST, last: true });
  assert.deepEqual(await say(2, '/1/bring', bring), { said: FIRST, last: false });
  assert.deepEqual(kestrel.ended(), []);
  await say(2, '/1/beat', BEAT);
  assert.deepEqual([kestrel.ended(), texts(kestrel)], [[1], []]);
});

test('a delivery that came in whole while a newer line spoke is not taken', async () => {
  const { kestrel } = await open();
  await kestrel.knock(2, 'kestrel');
  await kestrel.say(0, '/1/beat', BEAT);
  await kestrel.say(0, '/1/bring');
  await kestrel.say(1, '/1/beat', BEAT);
  await kestrel.comes(0, message({ things: [note('one')] }));
  assert.deepEqual([kestrel.ended(), texts(kestrel)], [[0], []]);
});

test('the line of one computer says nothing about that of another', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await kestrel.beat();
  await kestrel.beat('mill');
  assert.deepEqual([(await kestrel.send([note('one')])).said, (await kestrel.send([note('two')], 'mill')).said], [here('Halden'), here('Halden')]);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.id, one.computer]), [['one', 'kestrel'], ['two', 'mill']]);
});

test('the area that a thing stands in comes back, also when it is another than the computer thought', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.send([note('one', { area: 'Studio' })]);
  assert.deepEqual((await kestrel.send([note('two')])).said, here('Studio'));
});

const REFUSED = { said: 'taken', things: [{ said: 'not-allowed' }] };
test('an area that a computer may not bring for, one that it brings to and one that is invented sound the same', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.send([note('one')]);
  await kestrel.beat('mill');
  for (const more of [{}, { place: 'new' }, { area: 'Nowhere' }, { area: 'Nowhere', place: 'new' }]) assert.deepEqual((await kestrel.send([note('one', more)], 'mill')).said, REFUSED);
});

test('a name of a computer in a message counts for nothing, and neither does any other field nobody knows', async () => {
  const { kestrel } = await open();
  await saying(kestrel, [['/1/beat', message({ now: NOW, computer: 'mill' })], ['/1/bring', message({ computer: 'mill', things: [note('one', { computer: 'mill', came: '2020-01-01T00:00:00Z', number: 1 })] })]]);
  assert.deepEqual(kestrel.held('Halden').map(({ computer, came, number }) => [computer, came, number]), [['kestrel', NOW, 1]]);
});

const CLOCKS: [string, string, object][] = [
  ['five minutes ahead', '2026-12-15T08:35:00.000Z', HEARD],
  ['more than five minutes ahead', '2026-12-15T08:35:00.001Z', { said: 'clock-off', ahead: 300_001 }],
  ['five minutes behind', '2026-12-15T08:25:00.000Z', HEARD],
  ['more than five minutes behind', '2026-12-15T08:24:59.999Z', { said: 'clock-off', ahead: -300_001 }],
];
for (const [how, now, said] of CLOCKS) {
  test(`a clock that is ${how} is ${said === HEARD ? 'right enough' : 'refused with the reason, and so is what it brings until it is right'}`, async () => {
    const { kestrel } = await open();
    assert.deepEqual((await kestrel.beat('kestrel', now)).said, { ...said, ...OPENS });
    assert.deepEqual((await kestrel.send([note('one')])).said, said === HEARD ? here('Halden') : said);
    await kestrel.beat();
    assert.deepEqual((await kestrel.send([note('one')])).said, here('Halden'));
  });
}

const noMessage = { said: 'no-message' };
const DEEP = `{"now":${'['.repeat(5000)}${']'.repeat(5000)}}`;
const WRONG: [string, string, string, unknown?][] = [
  ['nothing readable', '/1/beat', 'After the audit.'], ['null', '/1/beat', 'null'], ['a list', '/1/beat', '[1]'], ['a number', '/1/beat', '1'], ['half a message', '/1/beat', BEAT.slice(0, -1)],
  ['U+2028 as it is', '/1/bring', message({ things: [note('one')] }).replace('audit', '\u2028')], ['U+2029 as it is', '/1/bring', message({ things: [note('one')] }).replace('audit', '\u2029')],
  ['an old version', '/0/beat', BEAT, { said: 'too-old' }], ['a version to come', '/2/beat', message({ moment: NOW }), { said: 'store-too-old' }], ['a message to come', '/2/whiteboard/Halden', 'After the audit.', { said: 'store-too-old' }],
  ['no time', '/1/beat', message({})], ['a time that is a number', '/1/beat', message({ now: 1 })], ['a day without a time', '/1/beat', message({ now: '2026-12-15' })], ['a time in words', '/1/beat', message({ now: 'Tue, 15 Dec 2026 08:30:00 GMT' })], ['a time of no day', '/1/beat', message({ now: '2026-13-41T08:30:00Z' })],
  ['a time only by its prototype', '/1/beat', `{"__proto__":{"now":"${NOW}"}}`], ['a time that is a deep list', '/1/beat', DEEP.slice(0, 1000)],
  ['no things', '/1/bring', message({})], ['things that are none', '/1/bring', message({ things: null })], ['things by name', '/1/bring', message({ things: { 0: note('one') } })],
  ['five hundred and one things', '/1/bring', message({ things: Array.from({ length: 501 }, (_, n) => note(`${n}`)) })], ['very many empty things', '/1/bring', message({ things: Array(30_000).fill({}) })],
  ['very many values in a field nobody knows', '/1/bring', message({ more: Array(30_000).fill(0), things: [note('one')] })],
  ['very deep things', '/1/bring', `{"things":${'['.repeat(30_000)}${']'.repeat(30_000)}}`],
];
for (const [what, path, text, said = noMessage] of WRONG) {
  test(`a message that is none is refused, and the next one is taken: ${what}`, async () => {
    const { kestrel } = await open();
    const all: [string, string][] = [['/1/beat', BEAT], [path, text], ['/1/bring', message({ things: [note('one')] })]];
    assert.deepEqual(await saying(kestrel, all), [HEARD, said, here('Halden')]);
    assert.deepEqual([kestrel.log, kestrel.life], [[], ['writer started']]);
  });
}
test('a message that the store does not have, an empty one and one that is too long end the line, before any of it is read', async () => {
  const { kestrel } = await open();
  for (const [path, text, length, said] of [...['/1/whiteboard', '/1', '/beat', '/one/beat', '/1.5/beat', '/-1/beat', ''].map((path) => [path, BEAT, undefined, 'no-message'] as const), ['/1/beat', '', undefined, 'no-message'], ['/1/beat', undefined, 64 * 1024 + 1, 'too-long'], ['/1/bring', undefined, 10 * 1024 * 1024 + 1, 'too-long']] as const) {
    const knock = kestrel.knocks();
    await kestrel.knock(1, 'kestrel');
    assert.deepEqual((await kestrel.say(knock, path, text, length)).said, { said: { said }, last: true });
  }
});

const LONG = 'x'.repeat(4097);
const field = (name: string, ...all: unknown[]) => all.map((one): [string, unknown] => [`${name}: ${JSON.stringify(one)?.slice(0, 30)}`, note('bad', { [name]: one })]);
const BAD: [string, unknown][] = [
  ...[null, 'After the audit.', 1, [], {}].map((one): [string, unknown] => [`a thing: ${JSON.stringify(one)}`, one]),
  ...['area', 'source', 'place', 'id', 'version'].flatMap((name) => field(name, undefined, null, 1, ['one'], { one: 1 }, LONG, '\ud83d')),
  ...field('text', undefined, null, 1, ['one'], { one: 1 }, '\ud83d'),
  ...field('said', null, 1, ['one'], { one: 1 }, LONG, '\ud83d'),
  ...field('names', null, 'old/1', 1, { one: 1 }, [null], [1], [['old/1']], [LONG], ['\ud83d'], Array(3001).fill('old/1')),
];
test('a thing with a wrong field is unreadable whatever is wrong, and the good one behind it is here', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  for (const [at, [what, bad]] of BAD.entries()) {
    const good = note(`${at}`);
    assert.deepEqual([what, (await kestrel.send([bad as typeof good, good])).said], [what, { said: 'taken', things: [{ said: 'unreadable' }, { said: 'here', area: 'Halden' }] }]);
  }
  assert.deepEqual([texts(kestrel).length, kestrel.log, kestrel.life], [BAD.length, [], ['writer started']]);
});

test('a text may hold very many signs that would mean something in a message', async () => {
  const { kestrel } = await open();
  const text = '\\"[{,\\\\"'.repeat(20_000);
  assert.deepEqual((await saying(kestrel, [['/1/beat', BEAT], ['/1/bring', message({ things: [note('one', { text })] })]])).at(-1), here('Halden'));
  assert.deepEqual(texts(kestrel), [text]);
});

test('names that mean something to the language are names like others', async () => {
  const { kestrel } = await open();
  await kestrel.card('__proto__.json', { area: 1, name: '__proto__', agents_on: ['this computer'] });
  await kestrel.allows();
  const odd = ['__proto__', 'constructor', 'toString', '', '\0', '../../..'];
  const [, taken] = await saying(kestrel, [['/1/beat', BEAT], ['/1/bring', message({ things: odd.map((one) => note(one, { place: one, version: one, names: [one], area: '__proto__' })) })]]);
  assert.deepEqual(taken, here(...odd.map(() => '__proto__')));
  assert.deepEqual(kestrel.held('__proto__').map((one) => [one.place, one.id, one.names]), odd.map((one) => [one, one, [one]]));
});

test('a kind that this release does not know is answered with not-yet, whatever else it holds, and the next thing goes on', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  assert.deepEqual((await kestrel.send([note('one', { source: 'whiteboard', text: undefined, strokes: [1, 2] }), note('two')])).said, { said: 'taken', things: [{ said: 'not-yet' }, { said: 'here', area: 'Halden' }] });
});

/** What a key hears that was taken back at the world's first moment. */
const BACK = { said: 'key-taken-back', at: NOW };
test('whoever has no key hears the same to everything, and nothing of it is read', async () => {
  const { kestrel } = await open();
  await kestrel.joins('finch');
  await kestrel.takeBack('finch');
  const all: [string, string][] = [['/1/beat', BEAT], ['/1/bring', message({ things: [note('one')] })], ['/1/beat', 'After the audit.'], ['/0/beat', BEAT], ['/2/beat', BEAT], ['/1/whiteboard', ''], ['/1/bring', 'x'.repeat(2000)]];
  for (const [from, said] of [['wren', { said: 'no-key' }], ['finch', BACK]] as const) {
    for (const one of all) assert.deepEqual(await says(kestrel, [one], from), [{ said, last: true }]);
  }
  assert.deepEqual([texts(kestrel), kestrel.life], [[], ['writer started']]);
});

test('a key that is taken back holds no longer on a line that is open, nor for a delivery that waits', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await kestrel.beat();
  await kestrel.beat('mill');
  await kestrel.hold('writer');
  const [first, waits] = [await kestrel.send([note('one')]), await kestrel.send([note('two')], 'mill')];
  await kestrel.takeBack('mill');
  await kestrel.release('writer');
  assert.deepEqual([first.said, waits.said, (await kestrel.beat('mill')).said], [here('Halden'), BACK, BACK]);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.id), ['one']);
});

test('a key that was taken back brings nothing for its computer, which has another one by now', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await kestrel.knock(2, 'mill');
  await kestrel.say(0, '/1/beat', BEAT);
  await kestrel.beat();
  await kestrel.hold('writer');
  await kestrel.send([note('one')]);
  // One waits for the writer, and the beat is still under way.
  const waits = await kestrel.say(0, '/1/bring', message({ things: [note('two')] }));
  const underWay = await kestrel.say(1, '/1/beat');
  await kestrel.takeBack('mill');
  await kestrel.joins('mill', 'the new mill');
  await kestrel.release('writer');
  await kestrel.comes(1, BEAT);
  assert.deepEqual([waits.said, underWay.said], [{ said: BACK, last: true }, { said: BACK, last: true }]);
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ['/1/bring', message({ things: [note('three')] })]], 'the new mill'), [HEARD, here('Halden')]);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.id), ['one', 'three']);
});

test('a line that shows no key is ended after ten seconds, half a handshake too, and so is one with a key nobody knows', async () => {
  const { world, kestrel } = await open();
  await kestrel.knock(1);
  await kestrel.knock(1, 'wren');
  await kestrel.knock(1, 'kestrel');
  await world.pass(9);
  assert.deepEqual(kestrel.ended(), []);
  await world.pass(1);
  assert.deepEqual(kestrel.ended(), [0, 1]);
});

test('of a thousand lines that show no key the oldest go, and a computer with a key comes through', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.knock(1000);
  assert.deepEqual(kestrel.ended(), Array.from({ length: 900 }, (_, n) => n));
  assert.deepEqual((await kestrel.send([note('one')])).said, here('Halden'));
  await kestrel.hangUp();
  assert.deepEqual((await kestrel.beat()).said, { ...HEARD, ...OPENS });
});

test('strangers from one address take no place from those of another, nor at the door for this computer alone', async () => {
  const { kestrel } = await open();
  // One line of a computer that is about to show its key, at each of the two doors, and then a flood.
  await kestrel.knock(1, undefined, 'mill');
  await kestrel.knock(1);
  await kestrel.knock(1000, undefined, 'finch');
  assert.deepEqual(kestrel.ended(), Array.from({ length: 980 }, (_, n) => n + 2));
  // From many addresses there are no more than a hundred either, and the oldest of the one with the most goes first.
  await kestrel.knock(200, undefined, 'each');
  assert.deepEqual([kestrel.ended().length, kestrel.ended().includes(1), kestrel.ended().slice(980, 999)], [1101, false, Array.from({ length: 19 }, (_, n) => n + 982)]);
});

test('of too many lines of one computer the oldest goes, and those of another stay', async () => {
  const { kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  await kestrel.knock(21, 'mill');
  assert.deepEqual(kestrel.ended(), [1]);
});

test('a line that closed is counted no longer', async () => {
  const { kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  for (let n = 0; n < 25; n++) {
    await kestrel.beat();
    await kestrel.hangUp();
  }
  assert.deepEqual(kestrel.ended(), []);
});

test('a delivery that never ends is ended after five minutes, and a quiet line too', async () => {
  const { world, kestrel } = await open();
  await kestrel.knock(2, 'kestrel');
  await kestrel.say(0, '/1/beat', BEAT);
  await world.pass(200);
  await kestrel.say(0, '/1/bring');
  await world.pass(99);
  assert.deepEqual(kestrel.ended(), []);
  await world.pass(1);
  assert.deepEqual(kestrel.ended(), [1]);
  await world.pass(199);
  assert.deepEqual(kestrel.ended(), [1]);
  await world.pass(1);
  assert.deepEqual(kestrel.ended(), [1, 0]);
});

test('a line whose delivery waits for the writer is not ended, however long it takes', async () => {
  const { world, kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  await kestrel.say(0, '/1/beat', BEAT);
  await kestrel.kill('writer', 'half');
  const waits = await kestrel.say(0, '/1/bring', message({ things: ['one', 'two', 'three', 'four'].map((id) => note(id)) }));
  for (let minute = 0; minute < 6; minute++) {
    await kestrel.kill('writer', 'half');
    await world.pass(60);
  }
  assert.deepEqual([kestrel.ended(), waits.said], [[], undefined]);
  await world.pass(60);
  assert.deepEqual([kestrel.ended(), waits.said !== undefined], [[], true]);
});

test('a second message on a line before the first was answered ends the line', async () => {
  const { kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  await kestrel.say(0, '/1/beat', BEAT);
  await kestrel.say(0, '/1/bring');
  assert.deepEqual([(await kestrel.say(0, '/1/beat', BEAT)).said, kestrel.ended()], [null, [0]]);
});

test('while one of the longest deliveries comes in, a second one is told later, a small one goes on, and the room is given back', async () => {
  const { kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  await kestrel.knock(1, 'mill');
  for (const knock of [0, 1]) await kestrel.say(knock, '/1/beat', BEAT);
  const longest = 10 * 1024 * 1024;
  await kestrel.say(0, '/1/bring', undefined, longest);
  assert.deepEqual((await kestrel.say(1, '/1/bring', undefined, longest)).said, { said: { said: 'later' }, last: false });
  assert.deepEqual((await kestrel.say(1, '/1/bring', message({ things: [note('two')] }))).said, { said: REFUSED, last: false });
  await kestrel.comes(0, message({ things: [note('one')] }));
  assert.equal((await kestrel.say(1, '/1/bring', undefined, longest)).said, undefined);
});

test('one computer keeps nobody else out, on however many lines and whatever it announces', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  const longest = 10 * 1024 * 1024;
  await kestrel.knock(20, 'mill');
  for (let n = 0; n < 19; n++) await kestrel.say(n, '/1/bring', undefined, n ? 1024 * 1024 : longest);
  await kestrel.say(19, '/1/beat', BEAT);
  assert.equal((await kestrel.say(19, '/1/bring', undefined, longest)).said, undefined);
  const small = message({ things: [note('one', { text: 'x'.repeat(1_000_000) })] });
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ['/1/bring', small]]), [HEARD, here('Halden')]);
});

test('a computer has one delivery under way, also when it opens a line for each, so the row before the writer stays free', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await kestrel.hold('writer');
  const bring = (id: string): [string, string][] => [['/1/beat', BEAT], ['/1/bring', message({ things: [note(id)] })]];
  const heard = [];
  await kestrel.knock(101, 'mill');
  for (let n = 0; n < 101; n++) {
    await kestrel.say(n, ...bring(`${n}`)[0]!);
    heard.push(await kestrel.say(n, ...bring(`${n}`)[1]!));
  }
  await kestrel.beat();
  const mine = await kestrel.send([note('one')]);
  await kestrel.release('writer');
  assert.deepEqual([heard[0]!.said, heard[1]!.said, mine.said], [{ said: here('Halden'), last: false }, { said: { said: 'later' }, last: false }, here('Halden')]);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.id), ['0', 'one']);
});

test('a delivery that takes four minutes to leave a slow computer is here', async () => {
  const { world, kestrel } = await open();
  await kestrel.beat();
  await kestrel.breaks('slow');
  const slow = await kestrel.send([note('one')]);
  await world.pass(240);
  assert.equal(slow.said, undefined);
  await kestrel.arrive();
  assert.deepEqual(slow.said, here('Halden'));
});

test('a beat may say more than it does today', async () => {
  const { kestrel } = await open();
  assert.deepEqual(await saying(kestrel, [['/1/beat', message({ now: NOW, trouble: 'x'.repeat(60_000) })]]), [HEARD]);
});

test('a fault behind the door is told as failed and no more, and the line goes on', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.send([note('poison')])).said, { said: 'taken', things: [{ said: 'failed' }] });
  assert.deepEqual((await kestrel.send([note('one')])).said, here('Halden'));
  assert.ok(kestrel.log.every((line) => ['a call failed', 'a helper ended'].includes(line)));
});

test('a day of broken lines played back gives the same archive', async () => {
  const day = await open();
  for (const [n, how] of (['before', 'after', 'half', 'garbled', 'refused', 'lost', 'wrong key'] as const).entries()) {
    await day.kestrel.beat();
    await day.kestrel.breaks(how);
    await day.kestrel.send([note(`${n}`)]);
    await day.world.pass(130);
  }
  await day.kestrel.beat();
  await day.kestrel.send(Array.from({ length: 7 }, (_, n) => note(`${n}`)));
  await day.kestrel.arrive();
  assert.equal(texts(day.kestrel).length, 7);
  const again = await open();
  await again.world.play(day.world.journal.map((line) => JSON.parse(line) as Move));
  assert.deepEqual([again.world.answers.map((one) => one.said), again.kestrel.held('Halden')], [day.world.answers.map((one) => one.said), day.kestrel.held('Halden')]);
});

test('the trouble of a computer is kept as it said it last, and what has another form is left out', async () => {
  const { kestrel } = await open();
  const beat = async (trouble: unknown) => {
    await says(kestrel, [['/1/beat', message({ now: NOW, trouble })]]);
    return kestrel.troubleOf('kestrel');
  };
  const good = { ofNoArea: [{ folder: '~/garden', conversations: 2 }], unsure: [{ folder: '~/sketches', conversations: 1 }], noFolder: 3, missing: ['claude-code'], tooLong: 1, unread: 0, lostFrom: '2026-12-19', stays: [{ why: 'elsewhere', conversations: 4 }] };
  const { lostFrom: _, stays: __, ...calm } = good;
  assert.deepEqual(await beat(good), good);
  assert.deepEqual(await beat({ ...good, lostFrom: 7, stays: [{ why: 'elsewhere', conversations: 0 }, { why: 'a reason of a later release', conversations: 1 }, null], note: 'a later release says more', ofNoArea: [{ folder: 7, conversations: 1 }, { folder: '~/garden', conversations: -1 }, null, ...good.ofNoArea] }), calm);
  const gone = { folders: ['~/plans'], many: 4 };
  assert.deepEqual(await beat({ ...good, gone }), { ...good, gone });
  for (const one of [7, { folders: ['~/plans'] }, { folders: [7], many: 4 }, { folders: ['~/plans'], many: -1 }]) assert.deepEqual(await beat({ ...good, gone: one }), good);
  // An earlier release said one number for all of them.
  assert.deepEqual(await beat({ ...good, stays: 4 }), { ...calm, lostFrom: good.lostFrom });
  for (const none of [undefined, null, 'trouble', {}, { ...good, ofNoArea: 'none' }, { ...good, unsure: undefined }, { ...good, noFolder: -1 }, { ...good, missing: [7] }, { ...good, tooLong: '1' }, { ...good, unread: 0.5 }]) assert.equal(await beat(none), undefined);
});

const FILE = Buffer.from('The plan of the hall.');
const SUM = sumOf(FILE);
const part = (from: number, to: number, more: object = {}) => ({ area: 'Halden', source: 'claude-code', sum: SUM, size: FILE.length, from, bytes: FILE.subarray(from, to).toString('base64'), ...more });
const parts = (upTo: number) => ({ said: 'parts', upTo });
const FILES = [{ of: 'picture', sum: SUM, size: FILE.length }, { of: 'more', not: 'gone' }];
const naming = () => note('one', { files: FILES });

test('a thing is here only when each file that it names is, and says what became of the others', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  assert.deepEqual([(await kestrel.send([naming(), note('two')])).said, texts(kestrel).length], [{ said: 'taken', things: [{ said: 'no-file', area: 'Halden' }, { said: 'here', area: 'Halden' }] }, 1]);
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ['/1/file', message(part(0, 7))], ['/1/file', message(part(0, 0))], ['/1/bring', message({ things: [naming()] })], ['/1/file', message(part(7, 99))], ['/1/bring', message({ things: [naming()] })]]), [HEARD, parts(7), parts(7), { said: 'taken', things: [{ said: 'no-file', area: 'Halden' }] }, parts(FILE.length), here('Halden')]);
  assert.deepEqual([kestrel.held('Halden').at(-1)?.files, kestrel.files('Halden')], [FILES, [SUM]]);
});

test('a file goes only into an area for which the computer may bring, and an invented one sounds the same', async () => {
  const { kestrel } = await open();
  const all = ['Halden', 'Nowhere'].map((area): [string, string] => ['/1/file', message(part(0, 99, { area }))]);
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ...all], 'mill'), [HEARD, { said: 'not-allowed' }, { said: 'not-allowed' }]);
  assert.deepEqual(kestrel.files('Halden'), []);
});

test('a computer hears of the areas that it may bring into or read, and of no other, whatever it names', async () => {
  const { kestrel } = await open();
  const beat = (...areas: string[]): [string, string] => ['/1/beat', message({ now: NOW, areas: areas.map((area) => ({ area, waits: 0 })) })];
  const none = { ...HEARD, opens: { brings: [], reads: [] } };
  assert.deepEqual(await saying(kestrel, [beat(), beat('Halden'), beat('Nowhere')], 'mill'), [none, none, none]);
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], read_by: ['mill'], sources: [{ kind: 'mail', on: 'mill' }] });
  await kestrel.allows();
  assert.deepEqual(await saying(kestrel, [beat(), beat('Studio')], 'mill'), Array(2).fill({ ...HEARD, opens: { brings: [{ area: 'Halden', kinds: ['mail'] }], reads: ['Halden'] } }));
});

test('a part of a file waits for the beat like a delivery, and what is no part is no message', async () => {
  const { kestrel } = await open();
  assert.deepEqual(await saying(kestrel, [['/1/file', message(part(0, 99))]]), [FIRST]);
  const odd = [{ sum: '../../cards/Halden.json' }, { sum: SUM.toUpperCase() }, { size: 500 * 1024 * 1024 + 1 }, { size: -1 }, { from: 0.5 }, { bytes: 'No base64!' }, { bytes: 7 }, { area: undefined }, { source: 7 }];
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ...odd.map((more): [string, string] => ['/1/file', message(part(0, 99, more))])]), [HEARD, ...odd.map(() => ({ said: 'no-message' }))]);
});

test('a thing that says of a file what nobody knows is unreadable', async () => {
  const { kestrel } = await open();
  await kestrel.beat();
  for (const files of ['plan.png', [{ of: 'picture' }], [{ of: 'picture', sum: '../x', size: 1 }], [{ of: 'picture', not: 'lost' }], [{ not: 'gone' }], Array(101).fill({ of: 'picture', not: 'gone' })]) {
    assert.deepEqual((await kestrel.send([note('one', { files })])).said, { said: 'taken', things: [{ said: 'unreadable' }] }, JSON.stringify(files).slice(0, 50));
  }
});

test('a part for which the disk has no room is not there, and comes again', async () => {
  const { kestrel } = await open();
  await kestrel.fill('part', 2);
  assert.deepEqual(await saying(kestrel, [['/1/beat', BEAT], ['/1/file', message(part(0, 99))], ['/1/file', message(part(0, 0))], ['/1/file', message(part(0, 99))]]), [HEARD, { said: 'failed' }, parts(0), parts(FILE.length)]);
});

const asks = (area: string, more: object = {}) => message({ area, conversations: [{ source: 't3', place: 'scanner' }], zone: 'Europe/Berlin', day: '2026-12-15', question: { words: ['audit'] }, ...more });
test('a question needs no beat, and its answer has the lines to print', async () => {
  const { kestrel } = await open();
  const [heard] = await saying(kestrel, [['/1/ask', asks('Halden')]]) as unknown as { said: string; answer: { looked: string; lines: string[] } }[];
  assert.deepEqual([heard!.said, heard!.answer.looked, heard!.answer.lines[0]], ['answered', 'part', 'Looked at part of Halden, up to 15 December 2026, 09:30.']);
});

test('a computer that may not read an area hears the same of one that holds something, one that holds nothing and one that is invented', async () => {
  const { world, kestrel } = await open();
  await kestrel.bring([note('one'), note('two')]);
  await world.pass(5);
  const heard = await saying(kestrel, ['Halden', 'Studio', 'Eldmoor'].map((area): [string, string] => ['/1/ask', asks(area)]), 'mill') as unknown as { answer: { area: string } }[];
  const alike = heard.map((one) => JSON.stringify(one).replaceAll(one.answer.area, 'AREA'));
  assert.deepEqual([heard.map(({ answer }) => answer.area), new Set(alike).size], [['Halden', 'Studio', 'Eldmoor'], 1]);
  assert.match(alike[0]!, /"reason":"not-allowed".*Nobody could look: this computer may not read the archive of AREA\. The card of AREA says which may, and a computer that is new on it waits until the person says yes: records open\. This does not mean there is nothing\./);
});

test('what is no question is refused, whatever is wrong with it, and the next one is answered', async () => {
  const { kestrel } = await open();
  const wrong = [message({}), asks('Halden', { conversations: 'scanner' }), asks('Halden', { conversations: [{ source: 't3' }] }), asks('Halden', { conversations: Array.from({ length: 11 }, () => ({ source: 't3', place: 'scanner' })) }), asks('Halden', { zone: 7 }), asks('Halden', { day: undefined })];
  const heard = await saying(kestrel, [...wrong, asks('Halden')].map((text): [string, string] => ['/1/ask', text])) as { said: string }[];
  assert.deepEqual(heard.map(({ said }) => said), [...wrong.map(() => 'no-message'), 'answered']);
});

test('questions on many lines never end the line on which their computer says how it is', async () => {
  const { kestrel } = await open();
  await kestrel.knock(1, 'kestrel');
  await kestrel.say(0, '/1/beat', BEAT);
  await kestrel.knock(40, 'kestrel');
  assert.ok(kestrel.ended().length && !kestrel.ended().includes(0), `ended: ${kestrel.ended().join()}`);
  assert.deepEqual((await kestrel.say(0, '/1/bring', message({ things: [note('one')] }))).said, { said: here('Halden'), last: false });
});
