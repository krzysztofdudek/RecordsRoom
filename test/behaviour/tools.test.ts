import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { sumOf as sumOfBytes } from '../../src/taker/bringing/domain/copy.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const SAID = '2026-12-09T08:55:00+01:00';
const card = (name: string, ...kinds: string[]) => ({ area: 1, name, agents_on: ['this computer'], recognise: { folders: [`/work/${name}`] }, sources: kinds.map((kind) => ({ kind, on: 'kestrel' })) });
const HALDEN = card('Halden', 'teams', 'mail', 'meetings');
const STUDIO = card('Studio', 'mail');
type Item = Record<string, unknown>;
const message = (at: number, more: Item = {}): Item => ({ at, from: 'halden-account', id: `message/${at}`, version: 1, kind: 'message', said: SAID, person: 'Ines Marchetti', in: 'chat/72', words: `Cash refunds stay at the till, ${at}.`, ...more });
const mail = (at: number, more: Item = {}): Item => ({ ...message(at), id: `mail/${at}`, kind: 'mail', in: 'thread/310', area: 'Halden', ...more });
const sumOf = (text: string) => sumOfBytes(Buffer.from(text));
const attached = (name: string, text: string) => ({ name, sum: sumOf(text), bytes: text.length });

/** Kestrel, whose cards have stood for a minute, and a tool that has these things when the taker starts again. */
async function open(items: Item[], more: Item = {}, cards: Record<string, unknown> = { 'Halden.json': HALDEN, 'Studio.json': STUDIO }) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards } } });
  const kestrel = world.on('kestrel');
  const does = kestrel.taker;
  await does('start');
  await world.pass(MINUTE);
  await does('kill');
  await does('tool', 'office', { items, ...more });
  const { takers } = kestrel;
  return {
    world, kestrel, takers, does,
    ids: (area = 'Halden') => kestrel.held(area).map(({ id }) => id),
    /** The last word to the tool of what became of its things. */
    kept: () => takers.asked('office').findLast(({ call }) => call === 'kept'),
    items: () => takers.asked('office').flatMap((one) => one.call === 'items' ? [one.after] : []),
  };
}
/** The store of this world has an empty certificate. */
const heard = (here: number, later: number[] = [], unreadable: number[] = []) => ({ call: 'kept', store: '', here, safe: 0, later, unreadable, deleted: [], done: [] });

test('what a tool offers is here a moment later, each thing with its source, where it belongs and when it was said, and the tool hears it', async () => {
  const meeting = { at: 9, from: 'halden-account', id: 'meeting/2026-12-07', version: 2, kind: 'meeting', begins: '2026-12-07T11:00:00+01:00', lines: [{ person: 'Tomas Reyl', words: 'Not before the audit.' }] };
  const { kestrel, does, takers, kept } = await open([message(3, { was: ['c-17'] }), meeting]);
  await does('start');
  assert.deepEqual(kestrel.held('Halden').map(({ source, place, id, version, said, names }) => [source, place, id, version, said, names]), [
    ['teams', '["halden-account","chat/72"]', 'message/message/3', '1', SAID, ['c-17']],
    ['meetings', '["halden-account","meeting/2026-12-07"]', 'meeting/meeting/2026-12-07', '2', meeting.begins, undefined],
  ]);
  const { at: _, was: __, ...words } = message(3, { was: ['c-17'] });
  assert.deepEqual([JSON.parse(kestrel.held('Halden')[0]!.text), kept(), takers.faults], [words, heard(9), []]);
});

test('each look goes on where the one before stopped, also after a new start, and nothing is asked for twice', async () => {
  const { world, does, ids, items } = await open([message(3)]);
  await does('start');
  await does('tool', 'office', { items: [message(3), message(4)] });
  await world.pass(MINUTE);
  await does('kill');
  await does('tool', 'office', { items: [message(3), message(4), message(8)] });
  await does('start');
  assert.deepEqual([ids(), items()], [['message/message/3', 'message/message/4', 'message/message/8'], [0, 3, 3, 4, 4, 8]]);
});

test('more things than one delivery holds come all the same, and in their order', async () => {
  const all = Array.from({ length: 250 }, (_, n) => message(2 * n + 1));
  const { does, ids, kept } = await open(all);
  await does('start');
  assert.deepEqual([ids(), kept()], [all.map(({ id }) => `message/${String(id)}`), heard(499)]);
});

test('a thing goes into the area that it names, or into the only one that takes such things from here, and else it waits', async () => {
  const { does, ids, kept, takers, world } = await open([message(1), mail(2), mail(3, { area: 'Studio' }), mail(4, { area: undefined }), mail(5, { area: 'garden' }), message(6, { area: 'Studio' })]);
  await does('start');
  assert.deepEqual([ids(), ids('Studio'), kept()], [['message/message/1', 'mail/mail/2'], ['mail/mail/3'], heard(6, [4, 5, 6])]);
  // The store would refuse the others too, but no word of them leaves the computer.
  assert.deepEqual(takers.sent.flatMap((one) => one === 'beat' ? [] : one), ['message/message/1', 'mail/mail/2', 'mail/mail/3']);
  await world.pass(MINUTE);
  assert.deepEqual([takers.note().tools.office.later, takers.note().trouble.unread], [[{ at: 4, id: 'mail/4', version: 1 }, { at: 5, area: 'garden', id: 'mail/5', version: 1 }, { at: 6, area: 'Studio', id: 'message/6', version: 1 }], 0]);
});

test('what waits is tried again within an hour, and comes in once a card takes it', async () => {
  const { does, ids, world, kestrel, kept } = await open([message(1, { area: 'Studio' }), message(2)]);
  await does('start');
  await kestrel.card('Studio.json', card('Studio', 'mail', 'teams'));
  await kestrel.card('Halden.json', card('Halden', 'mail', 'meetings'));
  await kestrel.allows();
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([ids(), ids('Studio'), kept()], [['message/message/2'], ['message/message/1'], heard(2)]);
});

test('a kind that this release does not know and what is kept apart stay with the tool, one that cannot be read is named to it, and nothing behind them waits', async () => {
  const { does, ids, kept, takers } = await open([message(1, { kind: 'parcel' }), message(2, { apart: true }), message(3, { version: 'two' }), message(4, { files: [{ name: 'plan.png' }] }), message(5)]);
  await does('start');
  assert.deepEqual([ids(), kept(), takers.faults], [['message/message/5'], heard(5, [1, 2], [3, 4]), []]);
});

test('a file comes in parts, and its thing once all of it is there', async () => {
  const { does, kestrel, kept, takers } = await open([message(1, { files: [attached('plan.png', 'the new doors')] }), message(2)], { files: { 'message/1 plan.png': 'the new doors' } });
  await does('start');
  assert.deepEqual([kestrel.held('Halden').map(({ id, files }) => [id, files]), kept()], [[['message/message/2', undefined], ['message/message/1', [{ of: 'plan.png', sum: sumOf('the new doors'), size: 13 }]]], heard(2)]);
  assert.deepEqual([takers.parts.map(({ from }) => from), kestrel.files('Halden')], [[0, 0, 4, 8, 12], [sumOf('the new doors')]]);
});

test('a thing that names no area is not taken for the only one that is left once a client\'s card is gone', async () => {
  const { world, kestrel, does, ids, kept } = await open([], {}, { 'Halden.json': { ...HALDEN, kind: 'own' }, 'Studio.json': { ...STUDIO, kind: 'client' } });
  await does('start');
  await kestrel.uncard('Studio.json');
  await world.pass(3 * MINUTE);
  await does('tool', 'office', { items: [mail(1, { area: undefined }), mail(2)] });
  await world.pass(2 * HOUR);
  assert.deepEqual([ids(), kept()], [['mail/mail/2'], heard(2, [1])]);
});

test('no further part of a file goes once another card stands there, nor its thing, and both go on when that one leaves their area alone', async () => {
  for (const parts of [2, 5]) {
    const text = 'the new doors';
    const { world, does, ids, takers } = await open([message(1, { files: [attached('plan.png', text)] })], { files: { 'message/1 plan.png': text } });
    await does('cardAmid', parts, 'Garden.json', card('Garden', 'mail'));
    await does('start');
    const amid = [takers.parts.length, ids()];
    await world.pass(3 * MINUTE);
    assert.deepEqual([amid, ids()], [[parts, []], ['message/message/1']]);
  }
});

test('a file that is not what the tool said of it does not come in, and its thing waits', async () => {
  const { does, ids, kept } = await open([message(1, { files: [attached('plan.png', 'the new doors')] }), message(2, { files: [attached('gone.png', 'nowhere')] }), message(3)], { files: { 'message/1 plan.png': 'the old doors' } });
  await does('start');
  assert.deepEqual([ids(), kept()], [['message/message/3'], heard(3, [1, 2])]);
});

test('a tool that lost its counting is asked from the beginning, and each thing still stands once', async () => {
  const { does, ids, world, kept } = await open([message(1), message(2), message(3)]);
  await does('start');
  await does('tool', 'office', { series: 'two', items: [{ ...message(3), at: 1 }, { ...message(4), at: 2 }] });
  await world.pass(MINUTE);
  assert.deepEqual([ids(), kept()], [[1, 2, 3, 4].map((n) => `message/message/${n}`), heard(2)]);
});

test('a tool that ends, or answers in another form, holds up no other, is told as one that cannot be read, and goes on once it can', async () => {
  const { does, ids, world, takers } = await open([message(1)]);
  await does('tool', 'archive', { items: [message(7)] });
  await does('start');
  assert.deepEqual(ids(), ['message/message/7', 'message/message/1']);
  for (const [n, says] of ['broken', {}, null, { series: 'one', up_to: 0, items: [] }, { series: 'one', up_to: 9, items: [{ at: 1 }] }, { series: 'one', up_to: 8, items: [message(9)] }].entries()) {
    await does('tool', 'archive', { says });
    await does('tool', 'office', { items: [message(1), message(n + 20)] });
    await world.pass(2 * MINUTE);
    assert.deepEqual([ids().at(-1), takers.note().trouble.unread], [`message/message/${n + 20}`, 1]);
  }
  await does('tool', 'archive', { says: undefined, items: [message(7), message(8)] });
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids().at(-1), takers.note().trouble.unread, takers.faults], ['message/message/8', 0, []]);
});

test('an area is as far as the last look at which its tools had no more, and one that takes nothing from a tool waits for none', async () => {
  const { does, world, takers } = await open([message(1)], {}, { 'Halden.json': HALDEN, 'Studio.json': card('Studio') });
  await does('start');
  const upTo = () => takers.note().upTo;
  const first = upTo();
  await does('tool', 'office', { says: 'broken' });
  await world.pass(5 * MINUTE);
  const broken = upTo();
  assert.deepEqual([first.Halden === first.Studio, broken.Halden, broken.Studio > first.Studio], [true, first.Halden, true]);
  await does('tool', 'office', { says: undefined });
  await world.pass(MINUTE);
  assert.equal(upTo().Halden, upTo().Studio);
});

test('while the store is away nothing is asked for, and when it breaks off in the middle nothing is lost', async () => {
  const { does, world, ids, items, kept } = await open([message(1), message(2)]);
  await does('unplugs', true);
  await does('start');
  assert.deepEqual(items(), []);
  await does('unplugs', false);
  await does('hears', 'bring', { said: 'away' });
  await world.pass(MINUTE);
  assert.deepEqual([ids(), kept()], [[], undefined]);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), kept()], [['message/message/1', 'message/message/2'], heard(2)]);
});

test('when the archive goes back to its copy, each tool is asked from the beginning, and what came later comes again', async () => {
  const { does, world, kestrel, ids, items } = await open([message(1)]);
  await does('start');
  await kestrel.opens('open', ['the passphrase', 'the passphrase']);
  await world.pass(HOUR + 2 * MINUTE);
  await does('tool', 'office', { items: [message(1), message(2)] });
  await world.pass(2 * MINUTE);
  const before = [ids(), kestrel.copy('Halden')!.ids.length];
  const { shown } = (await kestrel.opens('open restore', ['the passphrase'])).said as { shown: string[] };
  const moment = /"(.*)"/.exec(shown.at(-1)!)![1]!;
  await kestrel.opens(`open restore ${moment}`, ['the passphrase', 'the passphrase']);
  const back = ids();
  const asked = items().length;
  await world.pass(5 * MINUTE);
  assert.deepEqual([before, back, ids(), items()[asked]], [[['message/message/1', 'message/message/2'], 1], ['message/message/1'], ['message/message/1', 'message/message/2'], 0]);
});

test('what a tool handed over while the archive went back counts as nothing, and is asked for again before an area is whole', async () => {
  const { does, world, items, takers, kestrel } = await open([message(1), message(2)]);
  const { said } = await kestrel.beat();
  await does('unplugs', true);
  await does('start');
  const upTo = () => takers.note().upTo.Halden;
  const before = upTo();
  // It hears another life first, and the one of the store only with the first delivery.
  await does('hears', 'beat', { ...said as { said: 'heard' }, life: 'another' });
  await does('unplugs', false);
  await world.pass(MINUTE);
  const [first, tools, then] = [items(), takers.note().tools, upTo()];
  await world.pass(MINUTE);
  assert.deepEqual([first, tools, then === before || then === undefined, items(), takers.note().tools.office.here], [[0, 2], undefined, true, [0, 2, 0, 2], 2]);
});

test('one thing that no message holds, or over which the store fails, is found among the others', async () => {
  const { does, ids, kept } = await open([message(1), message(2), message(3)]);
  await does('hears', 'bring', { said: 'too-long' }, 2, 'message/message/2');
  await does('start');
  assert.deepEqual([ids(), kept()], [['message/message/1', 'message/message/3'], heard(3, [], [2])]);
  const other = await open([message(1), message(2), message(3)]);
  await other.does('hears', 'bring', { said: 'failed' }, 2, 'message/message/2');
  await other.does('start');
  assert.deepEqual([other.ids(), other.kept()], [['message/message/1', 'message/message/3'], heard(3, [2])]);
});

test('before the cards have stood for a minute no tool is asked, and one is never asked for which no card has a place', async () => {
  const { does, world, items, kestrel } = await open([message(1)]);
  await does('loses');
  await does('start');
  assert.deepEqual(items(), []);
  await world.pass(MINUTE);
  assert.deepEqual(items(), [0, 1]);
  await kestrel.card('Halden.json', card('Halden'));
  await kestrel.card('Studio.json', card('Studio'));
  await world.pass(2 * MINUTE);
  const asked = items().length;
  await world.pass(5 * MINUTE);
  assert.equal(items().length, asked);
});

test('from a tool of which a thousand things wait nothing more is asked, and nothing of it counts as here', async () => {
  const all = Array.from({ length: 1200 }, (_, n) => message(n + 1, { kind: 'parcel' }));
  const { does, kept, takers } = await open(all);
  await does('start');
  assert.deepEqual([kept(), takers.note().tools.office.later.length], [heard(1000, all.slice(0, 1000).map(({ at }) => at as number)), 1000]);
});

test('wherever the taker is killed, each thing is here once afterwards, with its file', async () => {
  const things = [message(1), message(2, { files: [attached('plan.png', 'the new doors')] }), message(3, { kind: 'parcel' }), message(4)];
  const files = { 'message/2 plan.png': 'the new doors' };
  const whole = await open(things, { files });
  await whole.does('start');
  const steps = whole.takers.steps();
  const wrong: unknown[] = [];
  for (let at = 1; at <= steps; at++) {
    const { does, ids, world, kept, kestrel } = await open(things, { files });
    await does('kill', at, at % 2 ? 'before' : 'after');
    await does('start');
    await does('start');
    await world.pass(MINUTE);
    const [all, last] = [ids().toSorted(), kept()];
    if (all.join() !== 'message/message/1,message/message/2,message/message/4' || last?.call !== 'kept' || last.here !== 4 || last.later.join() !== '3' || kestrel.files('Halden').length !== 1) wrong.push([at, all, last]);
  }
  assert.deepEqual([wrong, steps > 20], [[], true]);
});
