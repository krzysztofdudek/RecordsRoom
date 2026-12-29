import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { before, type Index } from '../../src/store/search/offers.ts';
import { beforeLines } from '../../src/both/answers/offers.ts';

type Quoted = { id: { outside: string }; who: string; beforeIt?: { text: { outside: string } } };
type Answer = { first: Quoted[]; closest: Quoted[]; count: number; also: string[]; refused?: string; lines: string[] };

/** A message of T3, which says who sent it. */
const thing = (id: string, role: 'user' | 'assistant', text: string, at: string, place: string) => {
  const payload = JSON.stringify({ id, role, createdBy: role === 'user' ? 'user' : 'agent', creationSource: role === 'user' ? 'web' : 'provider', text });
  return { area: 'Halden', source: 't3', place, id: `messages/${id}`, version: '1', said: at, text: JSON.stringify({ id: `messages/${id}`, row: { thread_id: place, run_id: 'r1', created_at: at, updated_at: at, payload_json: payload } }) };
};
let minute = 0;
const at = () => `2026-12-10T08:${String(minute++).padStart(2, '0')}:00.000Z`;
const agent = (id: string, text: string, place = id) => thing(id, 'assistant', text, at(), place);
const person = (id: string, text: string, place = id) => thing(id, 'user', text, at(), place);

async function open() {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: LAPTOP.computers.kestrel! } });
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'] });
  await kestrel.allows();
  await kestrel.beat();
  return {
    bring: async (...things: Parameters<typeof kestrel.bring>[0]) => {
      await kestrel.bring(things);
      await world.pass(2);
    },
    ask: async (before: string, words: string[], more: object = {}) => (await kestrel.ask('Halden', { before, words, ...more })).said as Answer,
  };
}
const ids = (all: Quoted[]) => all.map(({ id }) => id.outside.replace('messages/', ''));

test('under the first heading stands what the person said with all the words, also with those of the message they replied to', async () => {
  const { bring, ask } = await open();
  await bring(
    agent('asked', 'I read the plan. Does Returns go live before the audit?', 'letter'), person('no', 'No. After, as I said.', 'letter'),
    person('own', 'Returns goes live after the audit.'),
    person('apart', 'The audit is long. Lunch is at noon. Returns go on live television.'),
    agent('passing', 'The audit and the live Returns page are mentioned here. Anyway. Shall we stop for today?', 'stop'), person('stop', 'No, stop here for today.', 'stop'),
    agent('other', 'Returns go live after the audit.'),
  );
  const found = await ask('Does Returns go live before the audit, or after?', ['Returns', 'go live', 'audit']);
  assert.deepEqual([ids(found.first), found.count], [['own', 'no'], 2]);
  assert.deepEqual(found.first[1]!.beforeIt!.text, { outside: 'Does Returns go live before the audit?' });
  assert.deepEqual(ids(found.closest).toSorted(), ['apart', 'asked', 'other', 'passing', 'stop']);
  assert.deepEqual(ids(found.closest).slice(0, 2), ['stop', 'apart'], 'a short reply leads, and what the person said comes before what others said');
  assert.ok(found.lines.includes('2 hold these words: Returns, go live, audit. The newest first. Not looked for: go.'));
  assert.deepEqual(found.also, ['before', 'after'].filter((word) => found.also.includes(word)));
});

test('five stand under the first heading, the newest first, the rest is counted, and none of them stands again', async () => {
  const { bring, ask } = await open();
  await bring(...[1, 2, 3, 4, 5, 6, 7].map((n) => person(`${n}`, `The refunds are paid in cash, ${n}.`)));
  const found = await ask('Are refunds paid in cash?', ['refunds', 'cash']);
  assert.deepEqual([ids(found.first), found.count, ids(found.closest)], [['7', '6', '5', '4', '3'], 7, []]);
  assert.ok(found.lines.includes('5 of 7 that hold these words. The others: records find.'));
});

test('a short reply to a message that has the words leads the second heading', async () => {
  const { bring, ask } = await open();
  await bring(
    agent('offer', 'Refunds in cash stay at the till.\nThe other way is the card.\nA third is a voucher.\nWhich one?', 'till'), person('second', 'The second one.', 'till'),
    agent('noise', 'Refunds and cash, again.'),
  );
  const found = await ask('May the store pay refunds in cash?', ['refunds', 'cash']);
  assert.deepEqual([found.count, ids(found.closest)[0]], [0, 'second']);
  assert.match(found.closest[0]!.beforeIt!.text.outside, /Refunds in cash/);
});

test('a quotation in a message does not take the place of the question that the message replies to', async () => {
  const { bring, ask } = await open();
  await bring(
    agent('asked', 'Are refunds paid in cash?', 'quoting'),
    person('yes', '[that](t3-citation:x?text=The+floor+plan+is+new.) Yes.', 'quoting'),
  );
  const found = await ask('Are refunds paid in cash?', ['refunds', 'cash']);
  assert.deepEqual([found.count, ids(found.first)], [1, ['yes']]);
});

test('one word alone puts everything under the second heading', async () => {
  const { bring, ask } = await open();
  await bring(person('one', 'The refunds wait.'));
  const found = await ask('Do the refunds wait?', ['refunds']);
  assert.deepEqual([found.first, ids(found.closest)], [[], ['one']]);
  assert.ok(found.lines.includes('One word alone is not looked for here: refunds. What holds it stands below.'));
});

test('without --words all the words of the question count, and nothing found is said as far as it was looked', async () => {
  const { bring, ask } = await open();
  await bring(person('one', 'Lunch is at noon.'));
  const found = await ask('When is the audit of the refunds?', []);
  assert.deepEqual([found.first, found.closest, found.also], [[], [], []]);
  assert.ok(found.lines.includes('No answer with these words here, and nothing close.'));
  assert.equal((await ask('The audit?', ['audit'], { who: 'person' })).refused, 'no such filter');
});

test('it stops at two hundred, and says that there are more', async () => {
  const { bring, ask } = await open();
  await bring(...Array.from({ length: 203 }, (_, n) => person(`${n}`, `The refunds are paid in cash, ${n}.`, 'till')));
  const found = await ask('Are refunds paid in cash?', ['refunds', 'cash']);
  assert.deepEqual([found.count, ids(found.first)[0]], [200, '202']);
  assert.ok(found.lines.includes('5 of more than 200 that hold these words. The others: records find.'));
});

test('it stops after 0.8 seconds, and then says neither that there is nothing nor that it saw all', async () => {
  let read = 0;
  const newest = [1, 2, 3].map((number) => ({ its: [{ id: number, number, who: 'the person, typed' as const, at: number }], before: [] }));
  const look = {
    around: () => ({ holding: [], newest, desk: [] }),
    words: () => (read += 1, 'Refunds in cash.'),
    show: (id: number) => ({ number: id }),
    saying: () => undefined,
    match: () => ({ ids: [], cut: false }),
    holds: () => [],
    state: () => undefined,
  };
  const index = { look: async (work: (its: unknown) => object) => work(look) } as unknown as Index;
  // Half a second goes by at each look at the clock.
  let now = Date.parse('2026-12-15T08:00:00.000Z');
  const clock = { now: () => new Date(now += 500).toISOString(), later: () => () => {} };
  const found = await before(index, undefined as never, { before: 'Refunds in cash?', words: ['refunds', 'cash'] }, { zone: 'UTC', day: '2026-12-15' }, clock);
  assert.partialDeepStrictEqual(found, { count: 1, stopped: 'late' });
  assert.ok(read > 0);
  const lines = beforeLines({ looked: 'through', area: 'Halden', upTo: clock.now(), gaps: [], notes: [] }, { words: ['refunds', 'cash'], notLookedFor: [], also: [], isOneWord: false, first: [], count: 0, stopped: 'late', closest: [{ key: 'ke-0000000000', kind: 'conversation', source: 't3', who: 'the person, typed', at: clock.now(), computer: 'kestrel', title: { outside: 'Till' }, text: { outside: 'Cash.' }, without: [] }] }, 'UTC', 'mark');
  assert.ok(lines.includes('There was no time to look whether older ones here hold all the words.'));
  assert.ok(!lines.includes('In other words, or about something else.'));
});
