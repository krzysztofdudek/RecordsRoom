import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { sumOf } from '../../src/taker/bringing/domain/copy.ts';

const MINUTE = 60;
const SAID = '2026-12-09T08:55:00+01:00';
const card = { area: 1, name: 'Halden', agents_on: ['this computer'], recognise: { folders: ['/work/Halden'] }, sources: ['teams', 'mail', 'calendar', 'meetings', 'older'].map((kind) => ({ kind, on: 'kestrel' })) };
type Item = Record<string, unknown>;
type Outside = { outside: string };
type Result = { key: string; who: string; source: string; at: string; name?: Outside; title: Outside; text: Outside };
type Said = { looked: string; results: Result[]; first: Result[]; closest: Result[]; lines: string[]; entries: { who: string; text?: Outside }[] };
const thing = (at: number, kind: string, more: Item = {}): Item => ({ at, from: 'halden-account', id: `${kind}/${at}`, version: 1, kind, area: 'Halden', said: SAID, ...more });
const message = (at: number, words: string, more: Item = {}) => thing(at, 'message', { in: 'chat/72', person: 'Ines Marchetti', words, ...more });

/** Kestrel with a tool that has these things, and another one that has those of an older archive. */
async function open(items: Item[], older: Item[] = [], files: Record<string, string> = {}) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards: { 'Halden.json': card } } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(MINUTE);
  await kestrel.taker('kill');
  if (older.length) await kestrel.taker('tool', 'cabinet', { items: older, older: true });
  await kestrel.taker('tool', 'office', { items, files });
  await kestrel.taker('start');
  await world.pass(2 * MINUTE);
  const ask = async (question: object) => (await kestrel.ask('Halden', question)).said as unknown as Said;
  const find = async (...words: string[]) => (await ask({ words })).results;
  const offer = async (all: Item[]) => {
    await kestrel.taker('tool', 'office', { items: all });
    await world.pass(60 * MINUTE);
  };
  return { ask, find, offer };
}
const told = (all: Result[]) => all.map(({ who, text }) => [who, text.outside]);

test('what a tool brings is found with who said it, when, under what title, and opened with what stands around it', async () => {
  const { find, ask } = await open([
    message(1, 'No scanners before the audit.'),
    message(2, 'Then the shelves first.', { self: true, person: 'Lena Brandt' }),
    thing(3, 'mail', { in: 'thread/3', person: 'Tomas Reyl', title: 'Order', words: 'Send forty scanners.' }),
    thing(4, 'event', { title: 'Weekly', words: 'Bring the scanners.' }),
    thing(5, 'meeting', { title: 'Doors', lines: [{ person: 'Lena Brandt', self: true, words: 'Do the scanners fit?' }] }),
  ]);
  assert.deepEqual((await find('scanners')).map(({ source, who, name, title, at }) => [source, who, name?.outside, title.outside, at]).toSorted(), [
    ['calendar', 'nobody knows who', undefined, 'Weekly', '2026-12-09T07:55:00.000Z'],
    ['mail', 'another person', 'Tomas Reyl', 'Order', '2026-12-09T07:55:00.000Z'],
    ['meetings', 'the person, spoken', 'Lena Brandt', 'Doors', '2026-12-09T07:55:00.000Z'],
    ['teams', 'another person', 'Ines Marchetti', '', '2026-12-09T07:55:00.000Z'],
  ]);
  const [one] = await find('audit');
  assert.deepEqual((await ask({ read: one!.key })).entries.map(({ who, text }) => [who, text!.outside]), [['another person', 'No scanners before the audit.'], ['the person, typed', 'Then the shelves first.']]);
  const asked = await ask({ before: 'What did I say of the shelves?', words: ['shelves'] });
  assert.deepEqual(told([...asked.first, ...asked.closest])[0], ['the person, typed', 'Then the shelves first.']);
});

test('an attached file is told as not looked through', async () => {
  const plan = 'the new doors';
  const attached = { name: 'plan.png', sum: sumOf(Buffer.from(plan)), bytes: plan.length };
  const { ask } = await open([message(1, 'The scanners fit.', { files: [attached] })], [], { 'message/1 plan.png': plan });
  const { results, lines } = await ask({ words: ['scanners'] });
  assert.deepEqual([results.length, lines.includes('1 thing that came could not be read whole: 1 message with something attached. What was not read is not searched.')], [1, true]);
});

test('a higher version stands in place of the earlier one, and what was taken back is found no more', async () => {
  const first = message(1, 'The scanners land in January.');
  const other = message(2, 'Count the shelves.');
  const { find, ask, offer } = await open([first, other]);
  await offer([first, other, message(3, 'The scanners land in March.', { id: 'message/1', version: 2 })]);
  assert.deepEqual(told(await find('scanners')), [['another person', 'The scanners land in March.']]);
  await offer([first, other, message(3, '', { id: 'message/1', version: 2 }), { at: 4, from: 'halden-account', id: 'message/1', version: 3, kind: 'message', area: 'Halden', withdrawn: true }]);
  assert.deepEqual(await find('scanners'), []);
  const [left] = await find('shelves');
  assert.deepEqual((await ask({ read: left!.key })).entries.map(({ text }) => text!.outside), ['Count the shelves.']);
});

test('what an older archive and a tool both have stands once, as the tool has it, in one chat with the rest', async () => {
  const older = (at: number, id: string, words: string) => thing(at, 'message', { id, in: 'chat/72', person: 'Ines Marchetti', who: 'another person', words });
  const { find, ask } = await open([message(1, 'The scanners land in March.')], [older(1, 'message/1', 'The scanners land in January.'), older(2, 'message/9', 'Count the shelves.')]);
  const found = await find('scanners');
  assert.deepEqual(told(found), [['another person', 'The scanners land in March.']]);
  assert.deepEqual((await ask({ read: found[0]!.key })).entries.map(({ text }) => text!.outside).toSorted(), ['Count the shelves.', 'The scanners land in March.']);
});
