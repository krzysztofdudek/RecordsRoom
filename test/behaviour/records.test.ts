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

for (const what of ['records', 'places', 'register'] as const) {
  test(`of a delivery that finds the disk full at the ${what} nothing is said to be here, and afterwards each of its things stands once`, async () => {
    const { kestrel } = await open();
    const all = ['one', 'two', 'three'].map((id) => line(id));
    await kestrel.fill(what, 99);
    assert.deepEqual((await kestrel.bring(all)).said, ['failed', 'failed', 'failed']);
    await kestrel.mend();
    assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
    assert.deepEqual(ids(kestrel.held('Halden')).toSorted(), ['one', 'three', 'two']);
  });
}

for (const fate of ['before', 'done'] as const) {
  test(`a writer that is killed ${fate === 'done' ? 'once a delivery is on the disk, and before it says so,' : 'before a delivery'} has said nothing of it, and all of it stands once`, async () => {
    const { kestrel } = await open();
    await kestrel.kill('writer', fate);
    assert.deepEqual((await kestrel.bring(['one', 'two', 'three'].map((id) => line(id)))).said, ['here', 'here', 'here']);
    assert.deepEqual(ids(kestrel.held('Halden')), ['one', 'two', 'three']);
  });
}

test('a hundred things of one delivery wait for the disk as often as two, and what is refused among them holds up no other', async () => {
  const { kestrel } = await open();
  const waited = async (all: ReturnType<typeof line>[]) => {
    const before = kestrel.writes();
    const { said } = await kestrel.bring(all);
    return { said, writes: kestrel.writes() - before };
  };
  await kestrel.bring([line('first')]);
  const two = await waited([line('one'), line('two')]);
  const many = Array.from({ length: 100 }, (_, n) => line(`${n}`, n === 50 ? { text: 'After \ud83d the audit' } : n === 51 ? { area: 'Nowhere', place: 'nowhere' } : {}));
  assert.deepEqual(await waited(many), { said: many.map((_, n) => n === 50 ? 'unreadable' : n === 51 ? 'not-allowed' : 'here'), writes: two.writes });
  assert.equal(two.writes, 3);
});

const texts = (all: { text: string }[]) => all.map((one) => one.text);

test('a thing that two computers bring stands once', async () => {
  const { kestrel } = await open();
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  assert.deepEqual([(await kestrel.bring([line('one')])).said, (await kestrel.bring([line('one')], 'mill')).said], [['here'], ['here']]);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.id, one.computer]), [['one', 'kestrel']]);
});

test('the lines of a conversation that was copied into another one stand in both', async () => {
  const { kestrel } = await open();
  await kestrel.bring([line('one'), line('two'), ...['one', 'two', 'three'].map((id) => line(id, { place: 'returns, again' }))]);
  assert.deepEqual(kestrel.held('Halden').map((one) => `${one.id} of ${one.place}`), ['one of returns', 'two of returns', 'one of returns, again', 'two of returns, again', 'three of returns, again']);
});

test('another text under the same version stands beside the first, and both are known from then on', async () => {
  const { kestrel } = await open();
  const all = ['After the audit.', 'After the audit, on Monday.'].map((text) => line('one', { text }));
  for (let time = 0; time < 2; time++) assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here']);
  assert.deepEqual(texts(kestrel.held('Halden')), texts(all));
});

test('a further name of a thing that stands here is kept beside it, and no name comes in twice', async () => {
  const { kestrel } = await open();
  const named = (...names: string[]) => line('one', { names });
  for (const one of [line('one'), named('old/1'), line('one'), named('old/1', 'old/2'), named('old/2'), named('old/2', 'old/1'), named()]) assert.deepEqual((await kestrel.bring([one])).said, ['here']);
  const kept = [undefined, ['old/1'], ['old/1', 'old/2']];
  assert.deepEqual(kestrel.held('Halden').map((one) => one.names), kept);
  await kestrel.lose('register');
  await kestrel.kill('writer', 'before');
  await kestrel.bring([named('old/2', 'old/1'), line('one')]);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.names), kept);
  await kestrel.bring([line('one', { version: '2', names: ['old/1'] })]);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.version), ['1', '1', '1', '2']);
});

test('an older version of a message that is brought again is not taken for a new one', async () => {
  const { kestrel } = await open();
  const all = ['1', '2', '1'].map((version) => line('one', { version, text: `After the audit, ${version}.` }));
  assert.deepEqual((await kestrel.bring(all)).said, ['here', 'here', 'here']);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.version), ['1', '2']);
});

for (const source of ['documents', 'workspace', 't3']) {
  const note = (day: string) => line('Plan.md', { source, place: 'Returns', version: `sum of ${day}`, text: `The scanners land on ${day}.` });
  const [first, second] = [note('18 January'), note('11 January')];
  const three = texts([first, second, first]);
  const opened = async () => {
    const { kestrel } = await open();
    await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
    await kestrel.allows();
    return kestrel;
  };
  test(`a text that was changed back stands three times, the newest last, and is known: ${source}`, async () => {
    const kestrel = await opened();
    for (const one of [first, first, second, second, first, first]) assert.deepEqual((await kestrel.bring([one])).said, ['here']);
    assert.deepEqual(texts(kestrel.held('Halden')), three);
  });
  for (const lost of ['register', 'places'] as const) {
    test(`it is known as the newest also when the ${lost} is made again: ${source}`, async () => {
      const kestrel = await opened();
      await kestrel.bring([first, second, first]);
      await kestrel.lose(lost);
      await kestrel.kill('writer', 'before');
      assert.deepEqual((await kestrel.bring([first])).said, ['here']);
      assert.deepEqual(texts(kestrel.held('Halden')), three);
      await kestrel.bring([second]);
      assert.deepEqual(texts(kestrel.held('Halden')), [...three, second.text]);
    });
  }
  test(`it stands once also after a stop before it was noted: ${source}`, async () => {
    const kestrel = await opened();
    await kestrel.bring([first, second]);
    await kestrel.fill('register', 1);
    assert.deepEqual((await kestrel.bring([first])).said, ['here']);
    assert.deepEqual(texts(kestrel.held('Halden')), three);
  });
}

test('a line in a strange form comes in whole and is marked, and what stands behind it goes on', async () => {
  const { kestrel } = await open();
  const known = JSON.stringify({ type: 'user', uuid: 'two', message: { role: 'user', content: 'After the audit \ud83d' } });
  const strange = ['{"type":"user","uuid":"one","mess', '', '\ufeff{}\r', `{"type": "voice",  "words": "${'After the audit. '.repeat(200_000)}"}`, '{"type":"voice","half":"\\ud83d","zero":"\0\u2028"}'];
  const all = [...strange, known];
  assert.deepEqual((await kestrel.bring(all.map((text, at) => line(`${at}`, { text })))).said, all.map(() => 'here'));
  assert.deepEqual(texts(kestrel.held('Halden')), all);
  assert.deepEqual(kestrel.held('Halden').map((one) => one.holds), [...strange.map(() => ({ parts: [], strange: true })), { parts: [{ is: 'words', id: 'two' }] }]);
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
  await kestrel.allows();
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
  await kestrel.allows();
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
  const others = ['2026-12-01 00:30:00', '2026-12-01t00:30:00', '2026-12-01T00:30:00z', '12/01/2026', '2026-12-01', '2026-11-31T10:00:00Z', '2026-02-30T10:00:00', '2026-13-01T10:00:00Z', '2026-12-01T25:00:00Z', '2026-12-01T10:00:00+99:99', ' 2026-12-01T10:00:00Z', '7', ''];
  const times = ['2026-12-02T10:00:00Z', 'yesterday', '1970-01-01T00:00:00Z', '2027-03-01T00:00:00Z', undefined, ...others];
  await kestrel.bring(times.map((said, at) => line(`${at}`, { said })));
  assert.deepEqual(kestrel.held('Halden').toSorted((a, b) => a.number - b.number).map((one) => `${one.said} in ${one.week}`), times.map((said, at) => `${said} in ${at ? '2026-12-14' : '2026-11-30'}`));
});

test('a time counts in its own zone, and one without a zone in UTC, wherever the store stands', async () => {
  const { kestrel } = await open();
  const times = ['2026-12-07T08:00:00+14:00', '2026-12-06T20:00:00-05:00', '2026-12-07T00:30:00', '2026-12-07T00:30:00.000', '2026-12-07T13:59:59Z'];
  await kestrel.bring(times.map((said, at) => line(`${at}`, { said })));
  assert.deepEqual(kestrel.held('Halden').toSorted((a, b) => a.id.localeCompare(b.id)).map((one) => one.week), ['2026-11-30', '2026-12-07', '2026-12-07', '2026-12-07', '2026-12-07']);
});

test('a week that is over is packed after a quiet day, and what comes later for it opens the next part', async () => {
  const { world, kestrel } = await open();
  await kestrel.bring([line('one', { said: '2026-12-15T08:00:00Z' })]);
  await world.pass(7 * DAY);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.packed, one.part]), [[true, 1]]);
  await kestrel.bring([line('two', { said: '2026-12-15T09:00:00Z' })]);
  assert.deepEqual(kestrel.held('Halden').map((one) => [one.week, one.packed, one.part]), [['2026-12-14', true, 1], ['2026-12-14', false, 2]]);
});
