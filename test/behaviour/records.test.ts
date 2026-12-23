import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';

const open = async () => {
  const world = await openWorld(LAPTOP);
  return { world, kestrel: world.on('kestrel') };
};
const line = (id: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text: `After the audit, ${id}.`, ...more });
const ids = (all: { id: string }[]) => all.map((one) => one.id);
const DAY = 24 * 60 * 60;

test('here is said only when the thing is on the disk, and a thing brought again stands once', async () => {
  const { kestrel } = await open();
  await kestrel.fill('records', 9);
  assert.deepEqual((await kestrel.bring([line('one')])).said, ['failed']);
  assert.deepEqual(kestrel.held('Halden'), []);
  await kestrel.mend();
  assert.deepEqual((await kestrel.bring([line('one')])).said, ['here']);
  assert.deepEqual((await kestrel.bring([line('one')])).said, ['here']);
  assert.deepEqual(ids(kestrel.held('Halden')), ['one']);
});

for (const where of ['note', 'file', 'records'] as const) {
  test(`a disk that was full at the ${where} leaves records that go on, with the thing in them once`, async () => {
    const { kestrel } = await open();
    await kestrel.fill(where, 2);
    assert.deepEqual((await kestrel.bring([line('one')])).said, ['failed']);
    assert.deepEqual((await kestrel.bring([line('one'), line('two')])).said, ['here', 'here']);
    assert.deepEqual(kestrel.held('Halden').map((one) => `${one.id} in ${one.part}`).toSorted(), ['one in 1', 'two in 1']);
  });
}

for (const how of ['whole', 'gone', 'older'] as const) {
  test(`what was lost with a file is unknown at the next start and is taken again: ${how}`, async () => {
    const { kestrel } = await open();
    const all = [line('one'), line('two'), line('three')];
    await kestrel.bring([...all, line('four', { area: 'Studio', place: 'mill' })]);
    await kestrel.spoil('Halden', how);
    await kestrel.kill('writer', 'before');
    assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
    assert.deepEqual(ids(kestrel.held('Halden').filter((one) => !one.damaged)).toSorted(), ['one', 'three', 'two']);
    assert.deepEqual(ids(kestrel.held('Studio')), ['four']);
  });
}

for (const how of ['gone', 'older'] as const) {
  test(`what was lost while the writer ran is taken again after the next start: ${how}`, async () => {
    const { kestrel } = await open();
    const all = [line('one'), line('two'), line('three')];
    await kestrel.bring(all.slice(0, 2));
    await kestrel.spoil('Halden', how);
    await kestrel.bring(all.slice(2));
    await kestrel.kill('writer', 'before');
    assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
    assert.deepEqual(ids(kestrel.held('Halden')).toSorted(), ['one', 'three', 'two']);
  });
}

test('a file that may not be opened is not lost, and what it holds comes in once', async () => {
  const { kestrel } = await open();
  const all = [line('old', { said: '2026-11-03T08:00:00Z' }), line('one'), line('two')];
  await kestrel.bring(all.slice(0, 2));
  await kestrel.spoil('Halden', 'shut');
  await kestrel.kill('writer', 'before');
  assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
  assert.deepEqual(ids(kestrel.held('Halden')).toSorted(), ['old', 'one', 'two']);
});

test('what is lost beside a file that may not be opened is taken again once that is mended', async () => {
  const { kestrel } = await open();
  const all = [line('one'), line('old', { said: '2026-11-03T08:00:00Z' })];
  await kestrel.bring(all);
  await kestrel.spoil('Halden', 'gone');
  await kestrel.spoil('Halden', 'shut');
  await kestrel.kill('writer', 'before');
  await kestrel.bring(all);
  await kestrel.spoil('Halden', 'mended');
  await kestrel.kill('writer', 'before');
  assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here']);
  assert.deepEqual(ids(kestrel.held('Halden')).toSorted(), ['old', 'one']);
});

test('what comes for a lost week beside a file that may not be opened does not hide the loss', async () => {
  const { kestrel } = await open();
  const all = [line('old', { said: '2026-11-03T08:00:00Z' }), line('one'), line('new')];
  await kestrel.bring(all.slice(0, 2));
  await kestrel.spoil('Halden', 'gone');
  await kestrel.spoil('Halden', 'shut');
  await kestrel.kill('writer', 'before');
  await kestrel.bring(all.slice(2));
  await kestrel.spoil('Halden', 'mended');
  await kestrel.kill('writer', 'before');
  assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
  assert.deepEqual(ids(kestrel.held('Halden')).toSorted(), ['new', 'old', 'one']);
});

test('a line that cannot be read keeps its file from being packed, and no other', async () => {
  const { world, kestrel } = await open();
  await kestrel.bring([line('one'), line('two', { area: 'Studio', place: 'mill' })]);
  await kestrel.spoil('Halden', 'a line');
  await world.pass(8 * DAY);
  assert.deepEqual([kestrel.held('Halden'), kestrel.held('Studio')].map(([one]) => one!.packed), [false, true]);
});

test('a text with half a character in it is refused, and what comes with it goes in', async () => {
  const { kestrel } = await open();
  assert.deepEqual((await kestrel.bring([line('half', { text: 'After \ud83d the audit' }), line('two')])).said, ['unreadable', 'here']);
  assert.deepEqual(ids(kestrel.held('Halden')), ['two']);
});

test('all files that take nothing in any more are packed in the same hour', async () => {
  const { world, kestrel } = await open();
  await kestrel.bring(['2026-11-03', '2026-11-10', '2026-11-17'].map((day) => line(day, { said: `${day}T08:00:00Z` })));
  await world.pass(DAY + 1800);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.packed), [true, true, true]);
});

for (const where of ['places', 'register'] as const) {
  test(`a stop between the records and the ${where} is made good from the records`, async () => {
    const { kestrel } = await open();
    await kestrel.fill(where, 1);
    assert.deepEqual((await kestrel.bring([line('one')])).said, ['here']);
    assert.deepEqual([ids(kestrel.held('Halden')), Object.keys(kestrel.places()).length], [['one'], 1]);
  });
}

test('places that are lost are made again, as they grew, with the computer that brought each place first', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.bring([line('one'), line('two', { place: 'harbor' })]);
  await kestrel.bring([line('three')], 'mill');
  await kestrel.bring([line('four', { area: 'Studio', place: 'mill' })]);
  const grown = kestrel.places();
  assert.equal(Object.keys(grown).length, 3);
  await kestrel.lose('places');
  await kestrel.kill('writer', 'before');
  await kestrel.bring([line('one')]);
  assert.deepEqual(kestrel.places(), grown);
});

test('a known place decides, whatever the thing says', async () => {
  const { kestrel } = await open();
  await kestrel.bring([line('one')]);
  assert.deepEqual((await kestrel.bring([line('two', { area: 'Studio' })])).said, ['here']);
  assert.deepEqual([ids(kestrel.held('Halden')), kestrel.held('Studio')], [['one', 'two'], []]);
});

test('a place that another computer brought first is not taken from a computer that names another area', async () => {
  const { kestrel } = await open();
  await kestrel.card('Studio.json', { area: 1, name: 'Studio', agents_on: ['this computer', 'mill'] });
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.bring([line('one')]);
  assert.deepEqual((await kestrel.bring([line('two', { area: 'Studio' })], 'mill')).said, ['not-allowed']);
  assert.deepEqual([ids(kestrel.held('Halden')), kestrel.held('Studio')], [['one'], []]);
});

test('no number is given twice, however often the writer is killed', async () => {
  const { kestrel } = await open();
  for (const [at, how] of (['before', 'done', 'after', 'half'] as const).entries()) {
    await kestrel.kill('writer', how);
    await kestrel.bring([line(`${at}`)]);
    await kestrel.release('writer');
  }
  const numbers = kestrel.held('Halden').map((one) => one.number);
  assert.deepEqual([ids(kestrel.held('Halden')), new Set(numbers).size], [['0', '1', '2', '3'].slice(0, numbers.length), numbers.length]);
  assert.deepEqual(numbers, numbers.toSorted((a, b) => a - b));
});

test('a thing with an impossible time goes into the week it came in', async () => {
  const { kestrel } = await open();
  const times = ['2026-12-02T10:00:00Z', 'yesterday', '1970-01-01T00:00:00Z', '2027-03-01T00:00:00Z', undefined];
  await kestrel.bring(times.map((said, at) => line(`${at}`, { said })));
  assert.deepEqual(kestrel.held('Halden').toSorted((a, b) => a.id.localeCompare(b.id)).map((one) => one.week), ['2026-11-30', '2026-12-14', '2026-12-14', '2026-12-14', '2026-12-14']);
});

test('a week that is over is packed after a quiet day, and what comes later for it opens the next part', async () => {
  const { world, kestrel } = await open();
  await kestrel.bring([line('one', { said: '2026-12-15T08:00:00Z' })]);
  await world.pass(7 * DAY);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.packed, one.part]), [[true, 1]]);
  await kestrel.bring([line('two', { said: '2026-12-15T09:00:00Z' })]);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.week, one.packed, one.part]), [['2026-12-14', true, 1], ['2026-12-14', false, 2]]);
});
