import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { troublesIn } from '../../src/asker/asking/domain/health.ts';
import { healthLines } from '../../src/both/answers/offers.ts';
import type { Left } from '../../src/both/line/offers.ts';
import { deskLine } from '../../src/both/conversations/domain/desk.ts';

type Quoted = { who: string; source: string; back?: { why: string }; beforeIt?: { text: { outside: string } }; text: { outside: string } };
type Answer = { first: Quoted[]; count: number; lines: string[] };

const MINUTE = 60;
const card = (name: string) => ({ area: 1, name, agents_on: ['this computer'] });

const question = (words: string, more: object = {}) => ({ item: '41', area: 'Halden', project: 'Returns', kind: 'decision', shown: { short: 'Cash refunds', text: words, context: 'The till takes cards.', options: [{ choice: 'Pay in cash', leads: 'Refunds in cash at the till.' }, { choice: 'Card only', leads: 'No cash leaves the till.' }] }, ...more });
/** As `front-desk answers` gives it. */
const answered = (mark: string, at: string, words: string | null, more: { area?: string | null; question?: unknown; pick?: number; ended?: unknown; use?: unknown; proof?: null; to?: unknown; went_back?: unknown } = {}) => {
  const { area = 'Halden', pick = null, ...rest } = more;
  return { mark, person: 'Lena Brandt', at, question: question('Are refunds paid in cash?'), proof: { text: { area, pick, words, person: 'Lena Brandt', key: 'none', at }, signed: null }, ended: null, use: null, replies: [], here: null, ...rest };
};
const REFUND = answered('41/1', '2026-12-14T10:00:00Z', 'But only up to the price on the receipt.', { pick: 1 });

async function open(cards: Record<string, unknown> = { 'Halden.json': card('Halden') }) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(3 * MINUTE);
  return {
    world,
    kestrel,
    gives: async (answers: object[], more: { wentBack?: string } = {}) => {
      await kestrel.taker('desk', { answers: answers as Record<string, unknown>[], ...more });
      await world.pass(2 * MINUTE);
    },
    held: () => kestrel.held('Halden').filter(({ source }) => source === 'front-desk'),
    ask: async (words: string[]) => (await kestrel.ask('Halden', { before: 'Are refunds paid in cash?', words })).said as Answer,
  };
}

test('an answer of Front Desk comes in once with its question, and is found as what the person answered', async () => {
  const { gives, held, ask, world } = await open();
  await gives([REFUND, answered('41/2', '2026-12-14T11:00:00Z', 'Elsewhere.', { area: 'Mill' })]);
  await world.pass(3 * MINUTE);
  assert.deepEqual(held().map(({ place, id, version }) => [place, id, version]), [['front-desk/41', '41/1', '0']]);
  const found = await ask(['refunds', 'receipt']);
  assert.deepEqual(found.first.map(({ who, source, text }) => [who, source, text.outside]), [['the person, answering', 'front-desk', 'Pay in cash\nBut only up to the price on the receipt.']]);
  assert.match(found.first[0]!.beforeIt!.text.outside, /Are refunds paid in cash\?/);
  assert.match(found.lines.join('\n'), /Front Desk · the person, answering/);
});

test('the newest answer of Front Desk is one of the five, however much the person said since', async () => {
  const { gives, kestrel, ask, world } = await open();
  await gives([answered('40/1', '2026-12-01T10:00:00Z', 'Refunds in cash, as before.'), REFUND]);
  const said = (n: number) => {
    const at = `2026-12-15T08:0${n}:00.000Z`;
    const payload = JSON.stringify({ id: `${n}`, role: 'user', createdBy: 'user', creationSource: 'web', text: `Refunds are paid in cash, ${n}.` });
    return { area: 'Halden', source: 't3', place: `p${n}`, id: `messages/${n}`, version: '1', said: at, text: JSON.stringify({ id: `messages/${n}`, row: { thread_id: `p${n}`, run_id: 'r1', created_at: at, updated_at: at, payload_json: payload } }) };
  };
  await kestrel.bring([1, 2, 3, 4, 5, 6, 7].map(said));
  await world.pass(2);
  const found = await ask(['refunds', 'cash']);
  assert.deepEqual([found.first.map(({ source }) => source), found.count], [['t3', 't3', 't3', 't3', 'front-desk'], 9]);
  assert.match(found.first[4]!.text.outside, /receipt/);
});

test('an answer that was taken back or changed stands as such, with the one that took its place, and words stay', async () => {
  const { gives, held, ask } = await open();
  await gives([REFUND]);
  const gone = { at: '2026-12-15T07:00:00Z', why: 'replaced' };
  await gives([{ ...REFUND, ended: gone }, answered('41/2', gone.at, 'Refunds in cash after all, at any price.')]);
  assert.deepEqual(held().map(({ id, version }) => [id, version]), [['41/1', '0'], ['41/1', `${Date.parse(gone.at)}`], ['41/2', '0']]);
  const found = await ask(['refunds', 'cash']);
  assert.deepEqual(found.first.map(({ back }) => back?.why), [undefined, 'changed']);
  assert.match(found.lines.join('\n'), /changed on 15 December 2026/);
  // Taken back before its agent had it, only its name is left.
  await gives([{ mark: '41/2', person: 'Lena Brandt', at: gone.at, question: null, to: null, proof: null, ended: { at: '2026-12-15T08:00:00Z', why: 'taken-back' }, use: null, replies: [], here: null }]);
  assert.deepEqual((await ask(['refunds', 'cash'])).first.map(({ back }) => back?.why), ['taken back', 'changed']);
});

test('after the desk went back to a copy all is asked anew, and nothing stands twice', async () => {
  const { gives, held, kestrel } = await open();
  await gives([REFUND]);
  const back = { at: '2026-12-15T08:40:00Z', copy: '2026-12-15T00:00:00Z' };
  await gives([{ ...REFUND, went_back: back, use: { at: back.at } }], { wentBack: back.at });
  assert.deepEqual([held().length, kestrel.takers.askedDesk().filter((since) => since.startsWith('2000')).length >= 2], [1, true]);
});

test('a computer without the command is no fault, and one that prints another form is told as unread', async () => {
  const { kestrel, held, world } = await open();
  const unread = () => (kestrel.takers.note() as { trouble: { unread: number } }).trouble.unread;
  assert.deepEqual([held(), unread()], [[], 0]);
  await kestrel.taker('desk', { says: { form: 9 } });
  await world.pass(2 * MINUTE);
  assert.deepEqual([held(), unread()], [[], 1]);
});

test('the same answer from an older archive stands once, and the one of Front Desk is shown', async () => {
  const { gives, kestrel, ask, world } = await open();
  await kestrel.card('Halden.json', { ...card('Halden'), sources: [{ kind: 'older', on: 'kestrel' }] });
  await gives([REFUND]);
  const older = { id: 'front-desk/41/1', version: 1, kind: 'answer', from: 'cabinet', said: REFUND.at, person: 'Lena Brandt', who: 'answering', self: true, question: { by: 'Returns', text: 'Are refunds paid in cash?' }, words: 'Pay in cash, up to the price on the receipt.' };
  await kestrel.bring([{ area: 'Halden', source: 'older', place: JSON.stringify(['cabinet', older.id]), id: `answer/${older.id}`, version: '1', said: older.said, text: JSON.stringify(older) }]);
  await world.pass(2 * MINUTE);
  const found = await ask(['refunds', 'receipt']);
  assert.deepEqual([found.count, found.first.map(({ source }) => source)], [1, ['front-desk']]);
});

const WORDS = { mark: 'W1', person: 'Lena Brandt', at: '2026-12-14T12:00:00Z', question: null, to: { id: null, title: 'Lead' }, proof: { text: { area: null, words: 'Count the ramps.' }, signed: null }, ended: null, use: null, replies: [], here: null };
const note = (kestrel: Awaited<ReturnType<typeof open>>['kestrel']) => kestrel.takers.note() as Left & { desk?: { since: string; open?: Record<string, unknown> } };

test('words to the coordinator name no area, and beside a second card they wait and the state says it', async () => {
  const one = await open();
  await one.gives([WORDS]);
  assert.deepEqual(one.held().map(({ id }) => id), ['W1']);
  const two = await open({ 'Halden.json': card('Halden'), 'Mill.json': { area: 1, name: 'Mill', agents_on: ['mill'] } });
  await two.gives([WORDS]);
  assert.deepEqual([two.held(), note(two.kestrel).trouble.desk, note(two.kestrel).desk?.since.slice(0, 4)], [[], { waits: 1 }, '2000']);
});

test('words to the coordinator that waited come in once the desk names their area', async () => {
  const { gives, held, kestrel } = await open({ 'Halden.json': card('Halden'), 'Mill.json': { area: 1, name: 'Mill', agents_on: ['mill'] } });
  await gives([WORDS]);
  assert.deepEqual(held(), []);
  await gives([{ ...WORDS, to: { ...WORDS.to, area: 'Halden' } }]);
  assert.deepEqual([held().map(({ id }) => id), note(kestrel).trouble.desk], [['W1'], undefined]);
});

test('a desk that does not give its answers to this computer is told in one line, and nothing is broken', async () => {
  const { kestrel, world } = await open();
  await kestrel.taker('desk', { says: 'refused' });
  await world.pass(2 * MINUTE);
  const found = troublesIn(note(kestrel), note(kestrel).at, false).filter(({ why }) => why === 'desk');
  assert.deepEqual([found.map(({ is }) => is), found.flatMap((one) => healthLines(one, 'kestrel', 'kestrel', note(kestrel).at, 'UTC'))], [['works'], ['Front Desk does not give its answers to kestrel. Its settings have to name kestrel under "answers".']]);
});

test('an end that did not arrive is not forgotten, and after the desk went back the moment that was asked stays until all is here', async () => {
  const { gives, held, kestrel, world } = await open();
  await gives([REFUND]);
  const ended = { at: '2026-12-15T08:35:00Z', why: 'taken-back' };
  await kestrel.taker('hears', 'bring', { said: 'failed' }, 1000);
  await gives([{ mark: '41/1', person: 'Lena Brandt', at: ended.at, question: null, to: null, proof: null, ended, use: null, replies: [], here: null }], { wentBack: ended.at });
  assert.deepEqual([Object.keys(note(kestrel).desk!.open!), note(kestrel).desk!.since.slice(0, 4)], [['41/1'], '2000']);
  await kestrel.taker('hears', 'bring', { said: 'failed' }, 0);
  await world.pass(2 * MINUTE);
  assert.deepEqual([held().length, note(kestrel).desk!.open], [2, undefined]);
});

test('when an end is undone, the newest text is the one that counts', async () => {
  const { gives, held, ask } = await open();
  await gives([REFUND]);
  await gives([{ ...REFUND, ended: { at: '2026-12-15T08:35:00Z', why: 'taken-back' } }]);
  await gives([REFUND], { wentBack: '2026-12-15T08:40:00Z' });
  assert.deepEqual([held().length, (await ask(['refunds', 'receipt'])).first.map(({ back }) => back)], [3, [undefined]]);
  assert.equal(deskLine(held().at(-1)!.text)!.back, undefined);
});

test('words to the coordinator go to the card that takes the rest, once one does', async () => {
  const { gives, held, kestrel, world } = await open({ 'Halden.json': card('Halden'), 'Mill.json': { area: 1, name: 'Mill', agents_on: ['mill'] } });
  await gives([WORDS]);
  await kestrel.card('Halden.json', { ...card('Halden'), kind: 'own', takes_the_rest: true });
  await world.pass(5 * MINUTE);
  assert.deepEqual([held().map(({ id }) => id), note(kestrel).trouble.desk], [['W1'], undefined]);
});
