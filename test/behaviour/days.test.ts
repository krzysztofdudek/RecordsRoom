import assert from 'node:assert/strict';
import test from 'node:test';
import { openDay, playedBack, randomDay, type Act } from '../../sim/days.ts';
import { asText, fromText } from '../../sim/saved.ts';
import { archiveOf, forgetLooks, judge, timeless, type Truth } from '../../sim/sentences.ts';
import { DAYS } from '../../sim/worlds/days.ts';
import { openWorld, type Saved } from '../../sim/world.ts';
import saved from '../saved-worlds/1.json' with { type: 'json' };

const HOUR = 60 * 60;
/** More than a page of T3 holds. */
const LONG = 520;
/** Each of these really happened, so many times at least. */
const happened = (counts: Record<string, number>, least: Record<string, number>) => {
  for (const [what, times] of Object.entries(least)) assert.ok((counts[what] ?? 0) >= times, `${what}: ${counts[what] ?? 0} times, and it takes ${times}`);
};
/** The first of each kind of what is wrong. */
const holds = (wrong: string[], about = '') => assert.ok(!wrong.length, `${[...Map.groupBy(wrong, (one) => /sentence \d+|$/.exec(one)![0]).values()].map(([one]) => one).join('\n')}${about}`);
const FROM_THE_FIRST_DAY = { 'said to a busy agent': 1, 'a passage': 1, 'a comment on a quotation': 1, 'an answer in a box': 1, 'a box that a message repeats': 1, 'copied, with its original': 1, 'copied, without its original': 1 };

test('from the first day each word has its writer: said to a busy agent, beside a quotation, in a box, beside a yes, and in a thread that moved here', async () => {
  const { evening, acts } = await openDay(DAYS, 'first');
  for (const what of ['sent by an agent', 'a plan of an agent', 'written beside a yes or a no']) await acts.sends(what);
  await acts.asksInABox('agent');
  await acts.attachesOnly();
  const { wrong, counts, inOrder } = await evening();
  holds([...wrong, ...inOrder()]);
  happened(counts, { ...FROM_THE_FIRST_DAY, 'sent by an agent': 1, 'a plan of an agent': 1, 'written beside a yes or a no': 1, 'an answer in a box, of an agent': 1, 'a file without a word': 1 });
});

test('of a thread that T3 gives in more than one page no message is lost, and all stand in their order', async () => {
  const { acts, evening, truth } = await openDay(DAYS, 'long');
  await acts.talks(LONG);
  const { wrong, inOrder } = await evening();
  assert.ok(truth.words.length > LONG);
  holds([...wrong, ...inOrder()]);
});

test('whatever T3 does with its tables, its texts, its threads and its turns, nothing is lost, doubled or in another area', async () => {
  const { act, evening, goesBeforeAnew } = await openDay(DAYS, 'program');
  await act('elsewhere');
  await act('changesForm');
  await act('cuts', 'end');
  await act('cuts', 'middle');
  await act('beginsEmpty');
  await act('deletedWhileAway');
  for (const what of ['goesUnseen', 'goesAtOnce', 'goesThereAndBack', 'changesFolder', 'dropsProject'] as const) await act(what);
  await goesBeforeAnew();
  await act('chokes', false);
  await act('goesSlowly', true);
  await act('goesSlowly', false);
  const { wrong, counts } = await evening();
  holds(wrong);
  happened(counts, { 'T3 changed its form': 1, 'a text that T3 cut': 2, 'a turn that stayed empty': 1, 'deleted before the store had it': 1, 'deleted while the store was away': 1, 'waits between two areas': 1, 'commands that took their time': 2, 'moved before its first look': 1, 'there and back between two looks': 1, 'another folder, and no other project': 1, 'a project that was deleted': 1, 'something could not be read': 1 });
});

test('a day with a broken line, a clock an hour ahead and then set back, a killed writer and full disks holds all five sentences', async () => {
  const { act, evening } = await openDay(DAYS, 'broken');
  await act('setsClock', HOUR);
  for (const how of ['before', 'after', 'half', 'lost'] as const) await act('breaks', how, 1);
  await act('answers');
  await act('setsClock', -HOUR);
  for (const what of ['changes', 'killsWriter', 'cuts', 'killsTaker'] as const) await act(what);
  await act('chokes', true);
  await act('spoils');
  for (const what of ['records', 'register', 'index'] as const) await act('fillsStore', what);
  await act('fillsTaker', true);
  await act('frees');
  const { wrong, counts } = await evening();
  holds(wrong);
  happened(counts, { 'a delivery was cut': 3, 'a text was changed at an earlier time than before': 1, 'said after the clock went back': 2, 'the clock was set back': 1, 'the writer was killed': 1, 'the disk of the store was full': 1, 'the disk of the laptop was full': 1, 'something could not be read': 1, 'put aside, and then changed': 1 });
});

test('after a clock was set back no answer says that it looked through what is still on its way', async () => {
  const { act, evening } = await openDay(DAYS, 'register 121');
  await act('setsClock', -HOUR / 4);
  for (let times = 0; times < 2; times++) await act('fillsStore', 'register');
  holds((await evening()).wrong);
});

test('the same moves leave the same archive, and with other clocks all of it but the times', async () => {
  const { act, evening, world } = await openDay(DAYS, 'clocks');
  await act('answers');
  await act('setsClock', -HOUR);
  for (const what of ['types', 'cuts', 'killsWriter', 'breaks', 'fillsStore'] as Act[]) await act(what);
  // What is said around a move in an hour that a clock shows twice waits, so the threads go when it is over.
  await world.pass(2 * HOUR);
  for (const what of ['goes', 'types', 'goesUnseen'] as Act[]) await act(what);
  await act('setsClock', -HOUR / 6);
  for (const what of ['changes', 'takesBack'] as Act[]) await act(what);
  const { wrong, journal, truth, on } = await evening();
  holds(wrong);
  const its = await archiveOf(on, truth);
  assert.deepEqual(await playedBack(DAYS, 'clocks', journal, truth), its);
  const archive = timeless(its);
  const minutes = (by: number) => journal.map((move) => move.replace(/^(\["kestrel","set",")(.*)("\])$/, (_, before: string, at: string, after: string) => `${before}${new Date(Date.parse(at) + by * 60_000).toISOString()}${after}`));
  for (const [how, other] of Object.entries({ 'four minutes ahead': minutes(4), 'four minutes behind': minutes(-4), 'never set': journal.filter((move) => !move.startsWith('["kestrel","set"')) })) assert.deepEqual(timeless(await playedBack(DAYS, 'clocks', other, truth)), archive, `sentence 11: a clock ${how}`);
});

test('random days hold all five sentences, and each trap is sprung in them', async () => {
  const sum: Record<string, number> = {};
  for (const seed of ['5', '30', '60', '77']) {
    const { wrong, counts, journal, truth } = await randomDay(DAYS, seed, 25);
    holds(wrong, `\nseed ${seed}, with these moves:\n${journal.join('\n')}\nand this is true:\n${asText(truth)}`);
    for (const [what, times] of Object.entries(counts)) sum[what] = (sum[what] ?? 0) + times;
  }
  happened(sum, { ...FROM_THE_FIRST_DAY, 'said after the clock went back': 5, 'a text was changed at an earlier time than before': 2, 'a delivery was cut': 3, 'the disk of the laptop was full': 2, 'the disk of the store was full': 2, 'the writer was killed': 3, 'the taker was killed': 3, 'something could not be read': 2, 'waits between two areas': 1, 'commands that took their time': 1, 'a project that was deleted': 1, 'T3 changed its form': 1, 'a text that T3 cut': 1, 'a turn that stayed empty': 1, 'deleted while the store was away': 1, 'a plan of an agent': 1, 'a file without a word': 1, 'moved before its first look': 1, 'there and back between two looks': 1, 'another folder, and no other project': 1, 'the taker was set up anew': 1, 'the index was gone': 2, 'a word that the first line answers for': 300 });
});

test('a world that an earlier release saved opens, answers as the one that is played anew, and goes on', async () => {
  const { journal, truth, world: things } = fromText<{ journal: string[]; truth: Truth; world: Saved }>(JSON.stringify(saved));
  const world = await openWorld({ ...DAYS.world, seed: 'saved' }, [], things);
  const kestrel = world.on('kestrel');
  assert.equal(asText(fromText(asText(things))), asText(things));
  await kestrel.taker('start');
  await world.pass(HOUR);
  // The looks of the first world are gone, and with them where a moved thread was at each.
  forgetLooks(truth);
  const { atRest } = judge(kestrel, truth);
  const { wrong, found } = await atRest(14);
  holds(wrong);
  const newest = truth.words.filter(({ row, version }) => !truth.words.some((one) => one.row === row && one.version > version));
  assert.deepEqual([...found.keys()].toSorted(), newest.map(({ word }) => word));
  assert.deepEqual(timeless(await playedBack(DAYS, 'saved', journal, truth)).answers, timeless(await archiveOf(kestrel, truth)).answers);
  assert.equal(kestrel.held('Halden').concat(kestrel.held('Studio')).filter(({ id }) => id === 'messages/waits').length, 1);
  // What the earlier release brought is known to a taker that never saw it.
  await kestrel.taker('kill');
  await kestrel.taker('loses');
  await kestrel.taker('start');
  await world.pass(HOUR);
  holds((await atRest(14)).wrong);
});
