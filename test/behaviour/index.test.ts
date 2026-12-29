import assert from 'node:assert/strict';
import test from 'node:test';
import { FLOOR } from '../../src/both/room/offers.ts';
import { restAfter } from '../../src/both/time/offers.ts';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';

type Found = { looked?: string; reason?: string; lines?: string[]; next?: string; results: { key: string; id: { outside: string }; at: string }[]; upTo: string; gaps: object[]; notes: { note: string; things?: number }[] };
type Computer = Awaited<ReturnType<typeof openWorld>>['on'] extends (name: string) => infer C ? C : never;

const user = (id: string, content: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: '2026-12-15T08:00:00.000Z', text: JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', timestamp: '2026-12-15T08:00:00.000Z', message: { role: 'user', content } }), ...more });
const open = async (seed = LAPTOP.seed) => {
  const world = await openWorld({ ...LAPTOP, seed });
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
  await kestrel.allows();
  await kestrel.beat();
  const find = async (words: string, more: object = {}) => (await kestrel.ask('Halden', { words: [words], ...more })).said as Found;
  /** The writer ends over its next step, and starts again. */
  const end = async () => {
    await kestrel.kill('writer', 'before');
    await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
  };
  const restart = async () => {
    await end();
    // Only a delivery sets the search going again before the hour.
    await kestrel.bring([]);
    await world.pass(20);
  };
  return { world, kestrel, find, end, restart };
};
/** So many things that came could not be read. */
const leftOut = (found: Found) => found.notes.find(({ note }) => note === 'left-out')?.things ?? 0;
const ids = (found: Found) => found.results.map((one) => one.id.outside);

const WORDS = ['refund', 'audit', 'forklift', 'scanner', 'shelf', 'ledger', 'monday', 'plan'];
const DAYS = ['2026-12-14', '2026-12-10', '2026-11-30', '2026-11-20'];
/** Everything that a question can bring back. */
const allOf = async (kestrel: Computer) => {
  const answers: Found[] = [];
  for (const more of [{}, { source: 'workspace' }, { to: '2026-11-30' }, { from: '2026-12-10' }]) {
    for (const words of [...WORDS.map((one) => [one]), ['refund', 'audit', 'ledger']]) answers.push((await kestrel.ask('Halden', { words, limit: 50, ...more })).said as Found);
  }
  for (const key of new Set(answers.flatMap(({ results }) => results?.slice(0, 1).map((one) => one.key) ?? []))) answers.push((await kestrel.ask('Halden', { read: key, whole: true })).said as Found);
  // Of each answer the fence is another one.
  const said = answers.map(({ lines, next, ...one }) => one);
  return [...said, ...await Promise.all(['returns', 'audit'].flatMap((place) => Array.from({ length: 12 }, (_, n) => kestrel.entries('Halden', { source: 'claude-code', place, id: `${n}` }))))];
};

for (let at = 0; at < 36; at++) {
  /** In every third one the writer also ends over pieces. Those are left out for good, so it holds less than one made now. */
  const chokes = at % 3 === 2;
  test(`an index that grew over random days, kills and lost files ${chokes ? 'and pieces that end the writer becomes whole' : 'answers as one made now'}: ${at}`, async () => {
    const { world, kestrel, end, restart } = await open(`${at}`);
    let state = at * 7919 + 77_777;
    const below = (n: number) => Math.floor((state = state * 48271 % 2147483647) / 2147483647 * n);
    const one = <T>(of: readonly T[]) => of[below(of.length)]!;
    const thing = () => {
      const [id, place, said, version] = [`${below(12)}`, one(['returns', 'returns', 'audit']), `${one(DAYS)}T0${below(9)}:00:00.000Z`, one(['1', '1', '2', '10'])];
      const text = `The ${one(WORDS)} and the ${one(WORDS)}s.`;
      const more = { place, said, version, ...one([{}, { names: [`old/${id}`] }]) };
      const line = (fields: object) => ({ ...user(id, ''), ...more, text: JSON.stringify({ uuid: id, sessionId: place, timestamp: said, ...fields }) });
      return one([
        () => user(id, text, more),
        () => user(id, text, more),
        () => ({ ...user(`${one(['Plan', 'Order'])}.md`, ''), ...more, source: 'workspace', version: text, text }),
        () => line({ type: 'custom-title', customTitle: text }),
        () => line({ type: 'ai-title', aiTitle: text }),
        () => line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `call-${id}`, content: text }] } }),
        () => ({ ...user(id, ''), ...more, text: `{"type":"user","${text}` }),
      ])();
    };
    let spoilt = false;
    for (let n = 0; n < 40; n++) {
      await one([
        () => kestrel.bring(Array.from({ length: 1 + below(6) }, thing)),
        () => kestrel.bring([thing()]),
        () => world.pass(one([1, 2, 30, chokes ? 60 : 4000])),
        () => kestrel.kill('writer'),
        async () => {
          if (!kestrel.held('Halden').length) return;
          await kestrel.spoil('Halden', one(['a line', 'whole', 'shut', chokes ? 'chokes' : 'a line', 'gone', 'older', 'mended'] as const));
          spoilt = true;
          await end();
        },
        () => kestrel.fill('index', 2),
      ])();
    }
    if (spoilt) await kestrel.spoil('Halden', 'mended');
    await kestrel.mend();
    await restart();
    const grown = await allOf(kestrel);
    if (chokes) {
      const { looked, gaps } = grown[0] as Found;
      return assert.deepEqual([looked, gaps], ['through', []]);
    }
    await kestrel.lose('index');
    await restart();
    const now = await allOf(kestrel);
    // Only the first that differs, for all of them would fill the output.
    const other = grown.findIndex((one, n) => JSON.stringify(one) !== JSON.stringify(now[n]));
    assert.deepEqual(grown[other], now[other]);
    assert.ok(now.some((one) => (one as Found).results?.length), 'something is found, or nothing is proven');
    assert.ok(now.every((one) => (one as Found).looked !== 'nobody'));
  });
}

const [LATE, EARLY] = [user('late', 'The late audit.'), user('early', 'The early audit.', { said: '2026-12-10T08:00:00.000Z' })];
test('a piece over which the writer ends is left out after some tries and counted, and until then the answer says from which day it looked', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring([LATE, user('older', 'The older audit.', { said: '2026-12-07T08:00:00.000Z' }), EARLY]);
  await kestrel.spoil('Halden', 'chokes');
  await world.pass(3);
  const half = await find('audit');
  assert.deepEqual([ids(half), half.looked, half.gaps], [['late'], 'part', [{ reason: 'index-again', from: '2026-12-14' }]]);
  await world.pass(60);
  const all = await find('audit');
  assert.deepEqual([ids(all), all.looked, all.gaps, all.notes], [['late', 'older'], 'through', [], [{ note: 'left-out', things: 1 }]]);
});

test('a damaged line in another week does not make the tries of a piece forgotten, though each start tries it again', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring([EARLY]);
  await kestrel.spoil('Halden', 'chokes');
  await kestrel.bring([LATE]);
  await kestrel.spoil('Halden', 'a line');
  await world.pass(90);
  const { gaps, notes, looked } = await find('audit');
  assert.deepEqual([gaps, notes, looked], [[], [{ note: 'left-out', things: 2 }], 'through']);
  const starts = kestrel.life.filter((one) => one === 'writer started').length;
  assert.ok(starts > 4 && starts < 12, `${starts} starts of the writer`);
});

for (const how of ['whole', 'shut'] as const) {
  test(`a week that cannot be read is named, what was found in it is still found, and the rest once it is mended: ${how}`, async () => {
    const { world, kestrel, find, restart } = await open();
    await kestrel.bring([EARLY, LATE]);
    await world.pass(5);
    await kestrel.bring([user('last', 'The last audit.')]);
    await kestrel.spoil('Halden', how);
    await restart();
    const without = await find('audit');
    assert.deepEqual([ids(without), without.looked, without.gaps], [['late', 'early'], 'part', [{ reason: 'damaged', week: '2026-12-14' }]]);
    await kestrel.spoil('Halden', 'mended');
    await restart();
    const again = await find('audit');
    assert.deepEqual([ids(again), again.looked, again.gaps, again.notes], [['last', 'late', 'early'], 'through', [], []]);
  });
}

test('one damaged line is counted, hides nothing beside it, and is found once it is mended', async () => {
  const { kestrel, find, restart } = await open();
  await kestrel.bring([LATE, user('last', 'The last audit.')]);
  await kestrel.spoil('Halden', 'a line');
  await restart();
  const without = await find('audit');
  assert.deepEqual([ids(without), leftOut(without)], [['late'], 1]);
  await kestrel.spoil('Halden', 'mended');
  await restart();
  const again = await find('audit');
  assert.deepEqual([ids(again), leftOut(again)], [['last', 'late'], 0]);
});

test('what an earlier release could not read is read once a newer one starts, stands there once, and is counted no more', async () => {
  const { world, kestrel, find, restart } = await open();
  const torn = user('torn', '', { text: '{"type":"user","uuid":"torn' });
  const both = user('both', '', { text: JSON.stringify({ type: 'user', uuid: 'both', message: { role: 'user', content: [{ type: 'text', text: 'The audit of the quay.' }] } }) });
  await kestrel.readsLess(true);
  await kestrel.bring([EARLY, both, torn, LATE, { ...user('title', ''), text: JSON.stringify({ type: 'custom-title', uuid: 'title', sessionId: 'returns', customTitle: 'Returns weekly' }) }]);
  await world.pass(20);
  const before = await find('audit');
  assert.deepEqual([ids(before), leftOut(before), ids(await find('cut')).length, ids(await find('quay'))], [['both'], 5, 3, []]);
  await kestrel.readsLess(false);
  // The same program tries nothing again before it starts anew.
  await world.pass(3600);
  assert.equal(leftOut(await find('audit')), 5);
  await restart();
  const found = await find('audit');
  assert.deepEqual([ids(found), found.looked, leftOut(found)], [['late', 'early', 'both'], 'through', 1]);
  assert.deepEqual([ids(await find('quay')), ids(await find('cut')), ids(await find('weekly')).length > 0], [['both'], [], true]);
  await restart();
  assert.deepEqual([ids(await find('audit')), leftOut(await find('audit'))], [['late', 'early', 'both'], 1]);
});

test('while an older archive comes in nothing is read a second time, and an hour after its last thing all of it is, by itself and after a new start too', async () => {
  const CARD = { area: 1, name: 'Halden', agents_on: ['this computer'], sources: ['workspace', 'older'].map((kind) => ({ kind, on: 'this computer' })) };
  const older = (id: string) => ({ ...user(id, ''), source: 'older', text: JSON.stringify({ kind: 'message', words: 'The till.' }) });
  const both = user('both', '', { text: JSON.stringify({ type: 'user', uuid: 'both', message: { role: 'user', content: [{ type: 'text', text: 'The audit of the quay.' }] } }) });
  const { world, kestrel, find } = await open();
  await kestrel.card('Halden.json', CARD);
  await kestrel.allows();
  await kestrel.readsLess(true);
  await kestrel.bring([EARLY, both, LATE]);
  await world.pass(20);
  const quay = async () => ids(await find('quay'));
  await kestrel.readsLess(false);
  const restart = async () => {
    await kestrel.kill('writer', 'before');
    await kestrel.card('Halden.json', CARD);
  };
  // The beat that stands from before the start says that one is on its way.
  await kestrel.beat(undefined, undefined, undefined, [{ area: 'Halden', waits: 0, older: ['cabinet'] }]);
  await restart();
  await kestrel.bring([]);
  await world.pass(20);
  assert.deepEqual(await quay(), []);
  for (const id of ['one', 'two', 'three']) {
    await world.pass(40 * 60);
    assert.deepEqual((await kestrel.bring([older(id)])).said, ['here']);
    await world.pass(20);
    assert.deepEqual(await quay(), [], id);
  }
  // Nothing new comes any more. One thing is here already, and one waits for a file that never comes.
  const waits = { ...older('four'), files: [{ of: 'plan.png', sum: 'a'.repeat(64), size: 7 }] };
  for (let n = 0; n < 3; n++) {
    await world.pass(40 * 60);
    assert.deepEqual((await kestrel.bring([older('one'), waits])).said, ['here', 'no-file']);
  }
  await world.pass(60);
  assert.deepEqual(await quay(), ['both']);
});

test('a step is followed by a rest as long as it took, which a long one or a clock that somebody set does not stretch', () => {
  const after = (ended: string) => restAfter('2026-12-15T08:00:00.000Z', ended, 1_000);
  assert.deepEqual([after('2026-12-15T08:00:00.180Z'), after('2026-12-15T08:00:07.000Z'), after('2026-12-14T08:00:00.000Z')], [180, 1_000, 0]);
});
test('many pieces that an earlier release could not read, with others between them, are all read once a newer one starts', async () => {
  const { world, kestrel, find, restart } = await open();
  for (let turn = 0; turn < 10; turn++) {
    for (const [less, count] of [[true, 55], [false, 5]] as const) {
      await kestrel.readsLess(less);
      await kestrel.bring(Array.from({ length: count }, (_, n) => user(`${turn}-${less}-${n}`, `The audit ${turn} of shelf ${n}.`)));
      await world.pass(20);
    }
  }
  assert.equal(leftOut(await find('audit')), 550);
  await kestrel.readsLess(false);
  await restart();
  await world.pass(60);
  const found = await find('audit', { limit: 50 });
  assert.deepEqual([leftOut(found), found.looked, ids(await find('(cut)'))], [0, 'through', []]);
});

test('words that an earlier release did not find are searched once a newer one starts, though the thing is still not read whole', async () => {
  const { world, kestrel, find, restart } = await open();
  const frame = user('frame', '', { text: JSON.stringify({ type: 'frame-link', sessionId: 'returns', artifactCount: 1, title: 'The audit plan', note: 'After the audit.' }) });
  await kestrel.readsLess('no word');
  await kestrel.bring([frame]);
  await world.pass(20);
  assert.deepEqual(ids(await find('audit')), []);
  await kestrel.readsLess(false);
  for (let start = 0; start < 2; start++) {
    await restart();
    const found = await find('audit');
    assert.deepEqual([ids(found), leftOut(found)], [['frame'], 1]);
  }
});

test('a film that an earlier release counted as not read is counted no more once a newer one starts, and a printout still is', async () => {
  const { world, kestrel, find, restart } = await open();
  const gives = (id: string, text: string, name: string, mimeType: string) => ({
    ...user(id, ''), source: 't3', id: `messages/${id}`, version: '2026-12-15T08:00:00.000Z',
    text: JSON.stringify({ id: `messages/${id}`, row: { run_id: 'run-1', created_at: '2026-12-15T08:00:00.000Z', updated_at: '2026-12-15T08:00:00.000Z', payload_json: JSON.stringify({ id, role: 'user', text, createdBy: 'user', creationSource: 'web', attachments: [{ type: 'file', id: 'f', name, mimeType, sizeBytes: 7 }] }) } }),
  });
  await kestrel.readsLess(true);
  await kestrel.bring([gives('film', 'The audit of the dock.', 'dock.mp4', 'video/mp4'), gives('plan', 'The plan for the audit.', 'plan.pdf', 'application/pdf')]);
  await world.pass(20);
  assert.equal(leftOut(await find('audit')), 2);
  await kestrel.readsLess(false);
  await restart();
  const found = await find('audit');
  assert.deepEqual([ids(found), found.looked, leftOut(found)], [['messages/plan', 'messages/film'], 'through', 1]);
});

test('a piece that an earlier release read and over which this one ends is left out after some tries, and the others are read', async () => {
  const { world, kestrel, find, restart } = await open();
  await kestrel.readsLess(true);
  await kestrel.bring([EARLY, user('older', 'The older audit.', { said: '2026-12-10T07:00:00.000Z' }), LATE]);
  await world.pass(20);
  await kestrel.readsLess(false);
  await kestrel.spoil('Halden', 'chokes');
  await restart();
  await world.pass(120);
  assert.equal(leftOut(await find('audit')), 1);
  const starts = kestrel.life.filter((one) => one === 'writer started').length;
  await world.pass(3600);
  assert.equal(kestrel.life.filter((one) => one === 'writer started').length, starts);
});

for (const how of ['gone', 'older'] as const) {
  test(`what the records lost is not found any more, also when more came before anybody looked: ${how}`, async () => {
    const { world, kestrel, find, end } = await open();
    await kestrel.bring([user('kept', 'The kept audit.', { said: '2026-12-10T08:00:00.000Z' }), ...how === 'older' ? [user('first', 'The first audit.')] : [], LATE]);
    await world.pass(5);
    assert.ok(ids(await find('audit')).includes('late'));
    await kestrel.spoil('Halden', how);
    await end();
    await kestrel.bring([user('last', 'The last audit.')]);
    await world.pass(20);
    const { results, gaps, notes } = await find('audit');
    assert.deepEqual([results.map((one) => one.id.outside), gaps, notes], [['last', ...how === 'older' ? ['first'] : [], 'kept'], [], []]);
  });
}

test('a full disk is no fault of a message, and it is found once there is room', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.fill('index', 12);
  await kestrel.bring([LATE]);
  await world.pass(30);
  assert.equal((await find('audit')).reason, 'no-index');
  await world.pass(60);
  const found = await find('audit');
  assert.deepEqual([ids(found), leftOut(found)], [['late'], 0]);
});

test('what came and is not yet in a whole index is said to be missing', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring([LATE]);
  await world.pass(5);
  await kestrel.bring([EARLY]);
  await kestrel.spoil('Halden', 'chokes');
  await world.pass(3);
  const found = await find('audit');
  assert.deepEqual([ids(found), found.looked, found.upTo], [['late'], 'through', LAPTOP.firstDay]);
});

test('what is behind is named by the last thing before which nothing is missing, though the newest is read first', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring([user('before', 'The audit before.')]);
  await world.pass(5);
  await kestrel.fault('writer', 'index', 'always');
  await world.pass(3600);
  // An older week came in first, and the newest is read before it.
  await kestrel.bring([EARLY]);
  await kestrel.spoil('Halden', 'chokes');
  await world.pass(3600);
  await kestrel.bring([LATE]);
  await kestrel.mend();
  await world.pass(6);
  const found = await find('audit');
  assert.deepEqual([ids(found).toSorted(), found.looked, found.upTo], [['before', 'late'], 'part', LAPTOP.firstDay]);
});

test('an index of a new form is begun only when it fits beside the one before, which answers until then, and the state says why', async () => {
  const { world, kestrel, find, end } = await open();
  const said = async () => { const { shown } = (await kestrel.opens('open', ['the passphrase'])).said as { shown: string[] }; return shown.filter((one) => one.includes('index')); };
  await kestrel.bring([EARLY]);
  await world.pass(5);
  await kestrel.ageIndex();
  await end();
  await kestrel.storeHas(FLOOR + 1000);
  await kestrel.bring([LATE]);
  await world.pass(20);
  const short = await find('audit');
  assert.deepEqual([ids(short), short.looked, short.gaps], [['early'], 'part', [{ reason: 'not-searched-yet', since: '2026-12-15T08:30:05.000Z', noRoom: true }]]);
  assert.ok(short.lines!.some((one) => one.endsWith('is not searched yet, because the archive has no room for its index.')), short.lines!.join('\n'));
  assert.deepEqual(await said(), ['There is no room on kestrel for the index, so what comes in is not searched. Make room there, and it goes on by itself.']);
  await kestrel.storeHas();
  await world.pass(20);
  const whole = await find('audit');
  assert.deepEqual([ids(whole), whole.looked, whole.gaps, await said()], [['late', 'early'], 'through', [], []]);
});

test('an area that waits for the room to write its index anew holds up nothing new, its own nor that of another', async () => {
  const { world, kestrel, find, end } = await open();
  await kestrel.card('Eldmoor.json', { area: 1, name: 'Eldmoor', agents_on: ['this computer'] });
  await kestrel.allows();
  await kestrel.bring([EARLY, LATE]);
  await world.pass(5);
  await kestrel.spoil('Halden', 'gone');
  await kestrel.fill('anew', 1000);
  await end();
  await kestrel.bring([user('last', 'The last audit.'), { ...user('other', 'The other audit.'), area: 'Eldmoor', place: 'eldmoor' }]);
  await world.pass(20);
  const found = await find('audit');
  assert.deepEqual([ids(found), found.looked, found.gaps, found.notes], [['last', 'early'], 'through', [], []]);
  assert.deepEqual(ids((await kestrel.ask('Eldmoor', { words: ['audit'] })).said as Found), ['other']);
});

test('a deletion without room for a new index says so, and later it still knows what to look for, until nothing was found', async () => {
  const { world, kestrel, find, end } = await open();
  await kestrel.bring([EARLY, LATE]);
  await world.pass(5);
  const { number } = kestrel.held('Halden').find(({ id }) => id === 'late')!;
  await kestrel.fill('anew', 1);
  assert.equal(await kestrel.forget('Halden', [number]), 'full');
  assert.deepEqual(ids(await find('audit')), ['early']);
  await end();
  const signs = await kestrel.forget('Halden', [number]);
  assert.match(String(signs), /^[a-z]{10}$/);
  assert.deepEqual(await kestrel.forget('Halden', [number]), signs);
  assert.equal(await kestrel.proven('Halden', [number]), 'done');
  assert.deepEqual(await kestrel.forget('Halden', [number]), []);
});

test('an index that somebody takes away while the writer runs is begun again within a minute, and nothing has to come in for that', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring([EARLY, LATE]);
  await world.pass(5);
  await kestrel.lose('index');
  assert.equal((await find('audit')).reason, 'no-index');
  await kestrel.beat();
  await world.pass(5);
  const found = await find('audit');
  assert.deepEqual([ids(found), found.looked, kestrel.log], [['late', 'early'], 'through', []]);
});

for (const [what, how] of [['is not there', 'seen'], ['cannot be read', 'opened']] as const) {
  test(`a reader asks once more when the index ${what} for an instant, and does not have it made again`, async () => {
    const { world, kestrel, find } = await open();
    await kestrel.bring([LATE]);
    await world.pass(5);
    await kestrel.fill(how, 1);
    const found = await find('audit');
    await kestrel.bring([]);
    await world.pass(5);
    assert.deepEqual([found.reason, ids(found), kestrel.log], [undefined, ['late'], []]);
  });
}

test('a time that cannot be true counts as when the thing came, and a question may name any day', async () => {
  const { world, kestrel, find } = await open();
  await kestrel.bring(['0001-01-01', '1969-12-31', '2026-12-09', '9999-12-31'].map((day) => user(day, 'The audit.', { said: `${day}T08:00:00.000Z` })));
  await world.pass(5);
  const found = await find('audit');
  assert.deepEqual([ids(found).at(-1), new Set(found.results.map((one) => one.at.slice(0, 10)))], ['2026-12-09', new Set([LAPTOP.firstDay.slice(0, 10), '2026-12-09'])]);
  assert.deepEqual(ids(await find('audit', { to: '2026-12-09' })), ['2026-12-09']);
  for (const filter of [{ from: '9999-12-31' }, { to: '0001-01-01' }, { day: '1969-12-31' }, { from: '2026-12-31', to: '2026-01-01' }]) assert.deepEqual(ids(await find('audit', filter)), []);
});

test('what the taker brings from a file of the agent is found, and what is added to that file as well', async () => {
  const card = { area: 1, name: 'Halden', agents_on: ['this computer'], recognise: { folders: ['/work/returns'] } };
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards: { 'Halden.json': card } } } });
  const kestrel = world.on('kestrel');
  const said = (uuid: string, content: string) => `${JSON.stringify({ type: 'user', uuid, timestamp: LAPTOP.firstDay, cwd: '/work/returns', message: { role: 'user', content } })}\n`;
  const found = async (word: string) => ids((await kestrel.ask('Halden', { words: [word] })).said as Found);
  await kestrel.taker('writes', 'returns/one.jsonl', `${said('first', 'The refund of the harbor ledger.')}{"type"`);
  await kestrel.taker('start');
  await world.pass(300);
  assert.deepEqual([await found('refunds'), await found('forklift')], [['first'], []]);
  await kestrel.taker('writes', 'returns/one.jsonl', said('second', 'And the forklift.'));
  await world.pass(300);
  assert.deepEqual([await found('refunds'), await found('forklift')], [['first'], ['second']]);
});
