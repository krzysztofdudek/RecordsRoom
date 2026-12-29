import assert from 'node:assert/strict';
import test from 'node:test';
import { LONGEST, linesOf, written } from '../../src/both/line/offers.ts';
import { openWorld, type Move, type World } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';

/** One reader of each area, so that a second question has to wait behind the first. */
const ONE: World = { ...LAPTOP, computers: { kestrel: { ...LAPTOP.computers.kestrel!, readers: 1 } } };
const open = async (first: Move[] = [], laptop: World = ONE) => {
  const world = await openWorld(laptop, first);
  return { world, kestrel: world.on('kestrel') };
};
const note = (text: string) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id: text, version: '1', text });
const HALDEN = { area: 'Halden', refused: 'no words', lines: ['There is no word in the question that could be looked for.'] };
const READER = 'reader Halden';
const of = (life: string[], name: string) => life.filter((one) => one.startsWith(name)).map((one) => one.slice(name.length + 1));
const said = (all: { said?: unknown }[]) => all.map((one) => one.said);

for (const how of ['before', 'done', 'after'] as const) {
  test(`a writer that fails as "${how}" is started again`, async () => {
    const { kestrel } = await open();
    await kestrel.kill('writer', how);
    assert.deepEqual(said([await kestrel.bring([note('one')]), await kestrel.bring([note('two')])]), [['here'], ['here']]);
    assert.deepEqual(of(kestrel.life, 'writer'), ['started', 'ended', 'started']);
    assert.deepEqual(kestrel.log, ['a helper ended']);
  });
  test(`a reader that fails as "${how}" is started again`, async () => {
    const { kestrel } = await open();
    await kestrel.kill(READER, how);
    assert.deepEqual(said([await kestrel.ask('Halden', 'audit'), await kestrel.ask('Halden', 'audit')]), [HALDEN, HALDEN]);
    assert.deepEqual(of(kestrel.life, READER), ['started', 'ended', 'started']);
  });
}

test('a writer that says half a line and stands is ended after 60 seconds, and asked again', async () => {
  const { world, kestrel } = await open();
  await kestrel.kill('writer', 'half');
  const brought = await kestrel.bring([note('one')]);
  await world.pass(59);
  assert.equal(brought.said, undefined);
  await world.pass(1);
  assert.deepEqual([brought.said, of(kestrel.life, 'writer')], [['here'], ['started', 'ended', 'started']]);
});

test('a thing over which the writer ends twice is put aside when the next one goes through', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.bring([note('poison'), note('two')])).said, ['aside', 'here']);
  const before = kestrel.life.length;
  assert.deepEqual((await kestrel.bring([note('poison')])).said, ['aside']);
  assert.equal(kestrel.life.length, before, 'the writer is not asked again');
});

test('what was put aside does not end the writer again when it comes with others', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  await kestrel.bring([note('poison'), note('two')]);
  const ends = () => of(kestrel.life, 'writer').filter((one) => one === 'ended').length;
  const before = ends();
  assert.deepEqual((await kestrel.bring([note('poison'), note('three'), note('four')])).said, ['aside', 'here', 'here']);
  assert.equal(ends(), before);
});

test('two bad things side by side are both put aside, and the next one may come with the next delivery', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.bring([note('poison 1'), note('poison 2')])).said, ['failed', 'failed']);
  assert.deepEqual((await kestrel.bring([note('poison 1'), note('poison 2'), note('three')])).said, ['aside', 'aside', 'here']);
});

const BAD = [1, 2, 3, 4, 5, 6, 7].map((n) => note(`poison ${n}`));

test('seven bad things at the head of a source do not block it', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.bring([...BAD, note('good')])).said, Array(8).fill('failed'));
  assert.deepEqual((await kestrel.bring([...BAD, note('good')])).said, [...Array(7).fill('aside'), 'here']);
});

test('while the disk is full nothing is put aside', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', '', 'always');
  for (let n = 0; n < 4; n++) assert.deepEqual((await kestrel.bring([...BAD, note('good')])).said, Array(8).fill('failed'));
  await kestrel.mend();
  assert.deepEqual((await kestrel.bring([...BAD, note('good')])).said, Array(8).fill('here'));
});

test('after a full disk is freed, a new thing that goes first puts no healthy one aside', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', '', 'always');
  await kestrel.bring([note('one'), note('two')]);
  await kestrel.mend();
  assert.deepEqual((await kestrel.bring([note('one'), note('two'), note('new')])).said, ['here', 'here', 'here']);
});

test('a disk that was freed once and is full again puts no healthy thing aside', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', '', 'always');
  await kestrel.bring([note('healthy')]);
  await kestrel.mend();
  await kestrel.bring([note('new')]);
  await kestrel.fault('writer', '', 'always');
  assert.deepEqual((await kestrel.bring([note('healthy')])).said, ['failed']);
});

test('a healthy thing that was doubted with five bad ones is not held back by them', async () => {
  const { kestrel } = await open();
  const all = [...BAD.slice(0, 5), note('healthy')];
  await kestrel.fault('writer', '', 'always');
  await kestrel.bring(all);
  await kestrel.bring(all);
  await kestrel.mend();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.bring(all)).said, [...Array(5).fill('aside'), 'here']);
});

test('a thing that was refused did not go through', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  assert.deepEqual((await kestrel.bring([note('poison'), { ...note('two'), area: 'Nowhere' }])).said, ['failed', 'not-allowed']);
});

test('when the fault is gone, what failed goes through and nothing is put aside', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  await kestrel.bring([note('poison 1'), note('poison 2')]);
  await kestrel.mend();
  assert.deepEqual((await kestrel.bring([note('poison 1'), note('poison 2')])).said, ['here', 'here']);
});

test('what was put aside is tried again a day later, whatever the clock says', async () => {
  const { world, kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  await kestrel.bring([note('poison'), note('two')]);
  await kestrel.mend();
  await kestrel.set('2026-12-20T08:30:00.000Z');
  await world.pass(24 * 3600 - 1);
  assert.deepEqual((await kestrel.bring([note('poison')])).said, ['aside']);
  await world.pass(1);
  assert.deepEqual((await kestrel.bring([note('poison')])).said, ['here']);
});

test('one delivery at a time is at the writer, so the one behind is not blamed for the one before', async () => {
  const { kestrel } = await open();
  await kestrel.fault('writer', 'poison', 'always');
  await kestrel.hold('writer');
  const [bad, good] = [await kestrel.bring([note('poison')]), await kestrel.bring([note('two')])];
  await kestrel.release('writer');
  assert.deepEqual([good.said, bad.said], [['here'], ['failed']]);
});

test('one question at a time is at a reader, so the one behind is not failed by the one before', async () => {
  const { kestrel } = await open();
  await kestrel.fault(READER, 'poison', 'always');
  await kestrel.hold(READER);
  const [bad, good] = [await kestrel.ask('Halden', 'poison'), await kestrel.ask('Halden', 'audit')];
  await kestrel.release(READER);
  assert.deepEqual(said([bad, good]), ['failed', HALDEN]);
});

test('a writer that stands still for 60 seconds is ended, and the queue behind it says later when it is full', async () => {
  const { world, kestrel } = await open();
  await kestrel.kill('writer', 'half');
  const all = [];
  for (let n = 0; n < 101; n++) all.push(await kestrel.bring([note(`${n}`)]));
  assert.deepEqual([all[99]!.said, all[100]!.said], [undefined, ['later']]);
  await world.pass(60);
  assert.deepEqual([all[0]!.said, all[99]!.said], [['here'], ['here']]);
});

test('a reader ends after two quiet minutes, counted from its last answer', async () => {
  const { world, kestrel } = await open();
  await kestrel.ask('Halden', 'audit');
  await world.pass(119);
  await kestrel.ask('Halden', 'audit');
  await world.pass(119);
  assert.deepEqual(of(kestrel.life, READER), ['started']);
  await world.pass(1);
  assert.deepEqual(of(kestrel.life, READER), ['started', 'ended']);
});

test('after five seconds the asker hears late, and the reader goes on for thirty', async () => {
  const { world, kestrel } = await open();
  await kestrel.hold(READER);
  const slow = await kestrel.ask('Halden', 'audit');
  await world.pass(4);
  assert.equal(slow.said, undefined);
  await world.pass(1);
  assert.deepEqual([slow.said, of(kestrel.life, READER)], ['late', ['started']]);
  await world.pass(24);
  assert.deepEqual(of(kestrel.life, READER), ['started']);
  await world.pass(1);
  assert.deepEqual(of(kestrel.life, READER), ['started', 'ended']);
  assert.deepEqual((await kestrel.ask('Halden', 'audit')).said, HALDEN);
});

test('one that waited its five seconds behind another is late, and the reader is left alone', async () => {
  const { world, kestrel } = await open();
  await kestrel.hold(READER);
  const both = [await kestrel.ask('Halden', 'audit'), await kestrel.ask('Halden', 'mill')];
  await world.pass(5);
  assert.deepEqual([said(both), of(kestrel.life, READER)], [['late', 'late'], ['started']]);
});

test('a question that is late before its turn is not given to the reader', async () => {
  const { world, kestrel } = await open();
  await kestrel.hold(READER);
  await kestrel.fault(READER, 'mill');
  await kestrel.ask('Halden', 'audit');
  await kestrel.ask('Halden', 'mill');
  await world.pass(5);
  await kestrel.release(READER);
  assert.deepEqual(kestrel.log, []);
});

test('three questions of one area are looked at at the same time, and a fourth waits for a free reader', async () => {
  const { world, kestrel } = await open([], LAPTOP);
  const all = [];
  for (const word of ['audit', 'mill', 'ledger', 'pallet']) {
    await kestrel.hold(READER);
    all.push(await kestrel.ask('Halden', word));
  }
  assert.deepEqual(said(all), [undefined, undefined, undefined, undefined]);
  assert.deepEqual([1, 2, 3, 4].map((n) => kestrel.life.includes(`${READER}${n > 1 ? ` ${n}` : ''} started`)), [true, true, true, false]);
  await world.pass(5);
  assert.deepEqual(said(all), ['late', 'late', 'late', 'late']);
});

test('the two quiet minutes start only when no question of the area is left', async () => {
  const { world, kestrel } = await open();
  // The reader is started, so that the hold takes a question and not the start.
  await kestrel.ask('Halden', 'audit');
  await kestrel.hold(READER);
  await kestrel.ask('Halden', 'audit');
  await kestrel.ask('Halden', 'mill');
  await kestrel.kill(READER, 'half');
  await kestrel.release(READER);
  await world.pass(90);
  await kestrel.ask('Halden', 'audit');
  await world.pass(30);
  assert.deepEqual(of(kestrel.life, READER), ['started', 'ended', 'started']);
});

test('waits come due in the order of their time, also in one move', async () => {
  const { world, kestrel } = await open();
  await kestrel.hold(READER);
  const slow = await kestrel.ask('Halden', 'audit');
  await world.pass(3600);
  assert.deepEqual([slow.said, of(kestrel.life, READER)], ['late', ['started', 'ended']]);
});

test('setting the clock moves no wait', async () => {
  const { world, kestrel } = await open();
  await kestrel.hold(READER);
  const slow = await kestrel.ask('Halden', 'audit');
  await kestrel.set('2026-12-15T07:30:00.000Z');
  await world.pass(4);
  await kestrel.set('2026-12-16T08:30:00.000Z');
  assert.equal(slow.said, undefined);
  await world.pass(1);
  assert.equal(slow.said, 'late');
});

test('the store answers nobody before the writer has told it who may', async () => {
  const { kestrel } = await open([['kestrel', 'hold', 'writer']]);
  const asked = await kestrel.ask('Halden', 'audit');
  assert.equal(asked.said, undefined);
  await kestrel.release('writer');
  assert.deepEqual(asked.said, HALDEN);
});

test('a writer that fails before it first tells is started again after a pause', async () => {
  const { world, kestrel } = await open([['kestrel', 'failStart', 'writer', 2]]);
  const asked = await kestrel.ask('Halden', 'audit');
  await world.pass(5);
  assert.equal(asked.said, undefined);
  await world.pass(5);
  assert.deepEqual([asked.said, kestrel.log], [HALDEN, ['a call failed', 'a helper ended', 'a call failed', 'a helper ended']]);
});

test('a writer that stands still before it first tells is ended and started again', async () => {
  const { world, kestrel } = await open([['kestrel', 'hold', 'writer']]);
  const asked = await kestrel.ask('Halden', 'audit');
  await world.pass(605);
  assert.deepEqual(asked.said, HALDEN);
});

test('a card that takes a right away holds for the next question, the next thing and a question that waits', async () => {
  const { kestrel } = await open();
  await kestrel.hold(READER);
  const [first, waiting] = [await kestrel.ask('Halden', 'audit'), await kestrel.ask('Halden', 'mill')];
  await kestrel.card('Halden.json', { area: 1, name: 'Halden' });
  await kestrel.release(READER);
  assert.deepEqual(said([first, waiting, await kestrel.ask('Halden', 'audit'), await kestrel.bring([note('one')])]), [HALDEN, 'not-allowed', 'not-allowed', ['not-allowed']]);
});

test('a torn card shuts its area', async () => {
  const { kestrel } = await open();
  await kestrel.tear('Halden.json');
  assert.equal((await kestrel.ask('Halden', 'audit')).said, 'not-allowed');
});

test('each area has its own reader, which answers for it also when the question names another', async () => {
  const { kestrel } = await open();
  const answers = said([await kestrel.ask('Halden', { area: 'Studio' }), await kestrel.ask('Studio', { area: 'Halden' })]);
  assert.deepEqual(answers.map((one) => ({ ...one as object, lines: undefined })), ['Halden', 'Studio'].map((area) => ({ area, refused: 'no such filter', about: 'area', lines: undefined })));
});

test('a fault in a helper leaves fixed lines in the log, and no word of the question', async () => {
  const { kestrel } = await open();
  await kestrel.fault(READER);
  assert.deepEqual((await kestrel.ask('Halden', 'audit')).said, HALDEN);
  assert.deepEqual(kestrel.log, ['a call failed', 'a helper ended']);
});

test('a written line holds no sign that a reader of lines could break it at', () => {
  const line = written({ text: 'one\u2028two\u2029three\nfour' });
  assert.equal(line.split(/[\n\u2028\u2029]/).length, 2);
  assert.deepEqual(JSON.parse(line), { text: 'one\u2028two\u2029three\nfour' });
});

test('a line is given whole or not at all, and one too long is refused', () => {
  const read = linesOf();
  assert.deepEqual([read(Buffer.from('on')), read(Buffer.from('e\ntw')), read(Buffer.from('o\n'))], [[], ['one'], ['two']]);
  assert.equal(read(new Uint8Array(LONGEST + 1)), null);
});

test('the journal played back gives the same run', async () => {
  const day = await open();
  for (let n = 0; n < 8; n++) {
    await day.kestrel.kill('writer');
    await day.kestrel.bring([note(`${n}`)]);
  }
  await day.kestrel.fault('writer', 'poison', 'always');
  await day.kestrel.tear('Studio.json');
  await day.kestrel.hold(READER);
  await day.kestrel.ask('Halden', 'audit');
  await day.world.pass(40);
  await day.kestrel.set('2026-12-14T08:30:00.000Z');
  await day.kestrel.bring([note('poison'), note('nine')]);
  const again = await open();
  await again.world.play(day.world.journal.map((line) => JSON.parse(line) as Move));
  assert.deepEqual([again.world.journal, said(again.world.answers), again.kestrel.life, again.kestrel.log], [day.world.journal, said(day.world.answers), day.kestrel.life, day.kestrel.log]);
  assert.ok(['before', 'done', 'after'].every((how) => day.world.journal.includes(JSON.stringify(['kestrel', 'kill', 'writer', how]))), 'the seed drew each way to die');
});
