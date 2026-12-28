import assert from 'node:assert/strict';
import test from 'node:test';
import type { Heard } from '../../src/both/line/offers.ts';
import { deathsAt, openTaker } from '../../sim/taker.ts';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const RETURNS = 'returns/one.jsonl';
const HALDEN = { area: 1, name: 'Halden', agents_on: ['this computer'], recognise: { folders: ['/work/returns'] } };
const STUDIO = { area: 1, name: 'Studio', agents_on: ['this computer'], recognise: { folders: ['/work/studio'] } };

const at = { timestamp: LAPTOP.firstDay, cwd: '/work/returns' };
const lines = (...all: object[]) => all.map((one) => `${JSON.stringify(one)}\n`).join('');
const words = (uuid: string, more: object = {}) => ({ type: 'user', uuid, ...at, message: { role: 'user', content: `After the audit, ${uuid}.` }, ...more });
const command = (uuid: string, id = `call-${uuid}`) => ({ type: 'assistant', uuid, ...at, message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'ls shelves' } }] } });
const result = (uuid: string, id: string) => ({ type: 'user', uuid, ...at, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'three shelves' }] } });
/** These lines in two pieces. A file is read until its last line is whole, so with the first piece at its end more of it still comes. */
const parts = (...all: object[]) => [lines(...all).slice(0, 10), lines(...all).slice(10)] as const;
const HALF = '{"type":"mo';
/** Many of these stand in a file, all the same, and without an id. */
const MODE = { type: 'mode', mode: 'plan', sessionId: 'one' };

type Does = [string, ...unknown[]];
/** Kestrel with a card for each folder, and these moves of the agent's program before the taker starts. `knows`: it ran for a minute before there was any conversation, so it knows these cards. */
async function open(first: Does[] = [], cards: Record<string, unknown> = { 'Halden.json': HALDEN, 'Studio.json': STUDIO }, knows = true) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards } } });
  const kestrel = world.on('kestrel');
  const { takers } = kestrel;
  if (knows) {
    await kestrel.taker('start');
    await world.pass(MINUTE);
    await kestrel.taker('kill');
    takers.sent.length = 0;
  }
  for (const [does, ...given] of first) await (kestrel.taker as (...all: unknown[]) => Promise<void>)(does, ...given);
  return { world, kestrel, takers, does: kestrel.taker, ids: (area = 'Halden') => kestrel.held(area).map(({ id }) => id) };
}
const file = (text: string, way = RETURNS): Does => ['writes', way, text];
/** What the taker tells when nothing is wrong. */
const CALM = { ofNoArea: [], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0 };

test('what the program wrote is here a moment later, each line with its id, its place and its time', async () => {
  const { kestrel, does, takers } = await open([file(lines(words('a'), MODE, MODE, words('b')))]);
  await does('start');
  assert.deepEqual(kestrel.held('Halden').map(({ id, place, said }) => [id, place, said]), [['a', 'one', at.timestamp], ['a+1', 'one', undefined], ['a+2', 'one', undefined], ['b', 'one', at.timestamp]]);
  assert.deepEqual([takers.note().heard, takers.note().waits, takers.note().alone, takers.faults], ['heard', 0, 0, []]);
});

test('half a line waits for its other half, and once a file was read to the end of a line nothing of it comes any more', async () => {
  const [begins, ends] = parts(MODE);
  const { world, does, ids } = await open([file(lines(words('a'), words('b')) + begins)]);
  await does('start');
  assert.deepEqual(ids(), ['a', 'b']);
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b', 'b+1']);
  await does('grows', RETURNS, lines(words('c')));
  await does('writes', 'returns/two.jsonl', lines(words('d')));
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b', 'b+1']);
});

test('of the files only those come that lay there on the first day and that T3 does not know, also those of their agents', async () => {
  const { world, does, ids, takers } = await open([
    ['t3', 'project', 'returns', '/work/returns'], ['t3', 'thread', 'thread', 'returns'], ['t3', 'session', 'thread', 'session', 'one'], ['t3', 'not', 'changed'],
    file(lines(words('a'))), file(lines(words('b')), 'returns/one/subagents/agent-1.jsonl'), file(lines(words('c')), 'returns/two.jsonl'), file(lines(words('d')), 'returns/two/subagents/agent-2.jsonl'),
  ]);
  await does('start');
  assert.deepEqual([ids(), takers.copies()], [[], []]);
  // Not before T3 can say which of them it knows.
  await does('t3', 'not');
  await world.pass(MINUTE);
  assert.deepEqual(ids().filter((id) => !id.includes('/')).toSorted(), ['c', 'd']);
  await does('kill');
  await does('start');
  await does('writes', 'returns/three.jsonl', lines(words('e')));
  await world.pass(2 * MINUTE);
  assert.deepEqual(ids().filter((id) => !id.includes('/')).toSorted(), ['c', 'd']);
});

test('a first day on which a folder may not be opened, or the disk has no room, goes on until all is there', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'))), file(lines(words('b')), 'elsewhere/two.jsonl'), ['shuts', 'elsewhere/']]);
  await does('start');
  assert.deepEqual([ids(), takers.note().trouble.unread], [['a'], 1]);
  await does('full', true);
  await does('opens');
  await world.pass(MINUTE);
  assert.ok(takers.note().trouble.lostFrom);
  await does('full', false);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().trouble], [['a', 'b'], CALM]);
});

test('half a line at the end of a file that is gone is brought as it is', async () => {
  const { world, kestrel, does } = await open([file(`${lines(words('a'))}{"type":"user","te`), file(lines(words('c')), 'returns/two.jsonl')]);
  await does('start');
  await does('removes', RETURNS);
  await world.pass(MINUTE);
  assert.deepEqual(kestrel.held('Halden').filter(({ place }) => place === 'one').map(({ id, text }) => [id, text]).at(-1), ['a+1', '{"type":"user","te']);
});

test('a day without the store loses nothing, also of a conversation that the program deleted meanwhile', async () => {
  const { world, does, ids, takers } = await open([['unplugs', true], file(lines(words('a'), words('b'), MODE)), file(lines(words('c')), 'returns/two.jsonl')]);
  await does('start');
  await world.pass(HOUR);
  await does('removes', RETURNS);
  await world.pass(DAY);
  const { heard, since, waits, alone } = takers.note();
  assert.deepEqual([ids(), heard, since > at.timestamp, waits, alone], [[], 'away', true, Buffer.byteLength(lines(words('a'), words('b'), MODE, words('c'))), Buffer.byteLength(lines(words('a'), words('b'), MODE))]);
  await does('unplugs', false);
  await world.pass(MINUTE);
  assert.deepEqual([ids().toSorted(), takers.note().waits], [['a', 'b', 'b+1', 'c'], 0]);
});

test('since when the store is away is told, also after the taker was started again', async () => {
  const { world, does, takers } = await open([file(lines(words('a')))]);
  await does('start');
  await does('unplugs', true);
  await world.pass(MINUTE);
  const { at: first, since } = takers.note();
  await world.pass(HOUR);
  await does('kill');
  await does('start');
  assert.deepEqual([takers.note().since, takers.note().at > first], [since, true]);
  assert.equal(since, first);
});

test('what the taker had read is brought, although the store was away while a file was written anew and then deleted', async () => {
  const { world, does, ids } = await open([['unplugs', true], file(lines(words('a'), words('b')) + HALF)]);
  await does('start');
  for (const id of ['x', 'y']) {
    await does('writes', RETURNS, lines(words(id), MODE) + HALF);
    await world.pass(MINUTE);
  }
  await does('removes', RETURNS);
  await world.pass(MINUTE);
  await does('unplugs', false);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b', 'b+1', 'x', 'x+1', 'x+2', 'y', 'y+1']);
});

test('a long run of lines without an id gets the same ids however it is cut into deliveries', async () => {
  const [begins, ends] = parts(...Array(5).fill(MODE), words('b'), MODE);
  const { world, does, ids, takers } = await open([file(lines(words('a'), ...Array(130).fill(MODE)) + begins)]);
  await does('start');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', ...Array.from({ length: 135 }, (_, n) => `a+${n + 1}`), 'b', 'b+1']);
  assert.deepEqual(takers.sent.filter((one) => one !== 'beat').map((one) => one.length), [100, 31, 7]);
});

test('the text of a line comes as it stands in the file, over the seams of what is read at once', async () => {
  // Two bytes for each sign, so that a seam lies in the middle of one in one of the two lines.
  const all = [words('a'), ...['b', 'cc'].map((id) => words(id, { slug: '\u00e9'.repeat(200_000) }))].map((one) => JSON.stringify(one));
  const text = `${[...all, '\ufeff{"type":"mode"}'].join('\n')}\n`;
  const { kestrel, does } = await open([file(text)]);
  await does('start');
  const held = kestrel.held('Halden').map((one) => one.text);
  assert.ok(held.join('\n') === text.trimEnd() && held.length === 4);
});

test('a minute in which nothing happens looks into no file, however many there are', async () => {
  const quiet = async (count: number) => {
    const { world, does, takers } = await open(Array.from({ length: count }, (_, n) => file(lines(words(`a${n}`)) + HALF, `returns/${n}.jsonl`)));
    await does('start');
    // With the store there it looks each minute into its own copy, whether the line there is whole.
    await does('unplugs', true);
    const steps = takers.steps();
    await world.pass(MINUTE);
    return takers.steps() - steps;
  };
  assert.equal(await quiet(1), await quiet(7));
});

test('while the store is away, one beat goes out each minute and nothing else', async () => {
  const { world, does, takers } = await open([file(lines(words('a')))]);
  await does('unplugs', true);
  await does('start');
  await world.pass(9 * MINUTE);
  assert.deepEqual(takers.sent, Array(10).fill('beat'));
});

test('a file that was cut is read from its beginning, and what it had before stays', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'), MODE, words('b')) + HALF)]);
  const [begins, ends] = parts(MODE, words('c'));
  await does('start');
  await does('writes', RETURNS, lines(words('a')) + begins);
  await world.pass(MINUTE);
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.copies().length], [['a', 'a+1', 'b', 'b+1', 'c'], 2]);
});

test('a file that was written anew is read from its beginning, also when it is longer than before', async () => {
  const { world, does, ids } = await open([file(lines(words('a'), words('b')) + HALF)]);
  await does('start');
  await does('writes', RETURNS, lines(words('x'), words('y'), words('z')));
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b', 'b+1', 'x', 'y', 'z']);
});

test('a long file whose beginning stands and whose end was written anew is read from its beginning', async () => {
  const long = Array.from({ length: 60 }, (_, n) => words(`l${n}`));
  const { world, does, ids } = await open([file(lines(...long, words('old')) + HALF)]);
  await does('start');
  await does('writes', RETURNS, lines(...long, words('new'), words('more')));
  await world.pass(MINUTE);
  assert.deepEqual([ids().length, ids().slice(-3)], [64, ['old+1', 'new', 'more']]);
});

test('a long file whose beginning was written anew, with the same lines at the place where it was read last, is read from its beginning', async () => {
  const long = Array.from({ length: 60 }, (_, n) => words(`l${n}`));
  const [begins, ends] = parts(words('more'));
  const { world, does, ids } = await open([file(lines(words('old'), ...long) + begins)]);
  await does('start');
  await does('writes', RETURNS, lines(words('new'), ...long) + begins + ends);
  await world.pass(MINUTE);
  assert.deepEqual([ids().length, ids().slice(-3)], [64, ['l59+1', 'new', 'more']]);
});

test('a file that grew while the clock stood an hour back is found', async () => {
  const [begins, ends] = parts(words('b'));
  const { world, kestrel, does, ids } = await open([file(lines(words('a')) + begins)]);
  await does('start');
  await kestrel.set('2026-12-15T07:30:00.000Z');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b']);
});

test('a command without a result is held for an hour, what stands behind it goes on, and here stays before it', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'), command('b'), words('c')))]);
  await does('start');
  assert.deepEqual([ids(), takers.note().waits], [['a', 'c'], lines(command('b')).length - 1]);
  await world.pass(59 * MINUTE);
  assert.deepEqual(ids(), ['a', 'c']);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().waits], [['a', 'c', 'b'], 0]);
});

test('a command goes with its result, in front of it', async () => {
  const [begins, ends] = parts(result('d', 'call-b'));
  const { world, does, ids, takers } = await open([file(lines(command('b'), words('c')) + begins)]);
  await does('start');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.sent.at(-1)], [['c', 'b', 'd'], ['b', 'd']]);
});

test('a command that was held comes also when the taker was killed, and when its folder went back', async () => {
  const [begins, ends] = parts(words('c'));
  const { world, does, ids } = await open([file(lines(words('a'), command('b')) + begins)]);
  await does('start');
  await does('copiesFolder');
  await does('grows', RETURNS, ends);
  await world.pass(30 * MINUTE);
  await does('kill');
  await does('start');
  assert.deepEqual(ids(), ['a', 'c']);
  await does('kill');
  await does('putsBack');
  await does('start');
  await world.pass(29 * MINUTE);
  assert.deepEqual(ids(), ['a', 'c']);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'c', 'b']);
});

test('a command is held for an hour in all, however often the taker is started anew, and a clock that jumped makes it no longer than another hour', async () => {
  for (const [set, more] of [[undefined, 20], ['2026-12-01T08:30:00.000Z', 60], ['2027-02-01T08:30:00.000Z', 0]] as const) {
    const { world, kestrel, does, ids } = await open([file(lines(words('a'), command('b')))]);
    for (let n = 0; n < 2; n++) {
      await does('start');
      await world.pass(20 * MINUTE);
      await does('kill');
    }
    if (set) await kestrel.set(set);
    await does('start');
    for (let n = more; n > 0; n--) {
      assert.deepEqual(ids(), ['a'], `${n} minutes before, ${set}`);
      await world.pass(MINUTE);
    }
    assert.deepEqual(ids(), ['a', 'b'], set);
  }
});

test('at the floor the taker stops, says from which day on something will be lost, and goes on when there is room', async () => {
  const { world, does, ids, takers, kestrel } = await open([['unplugs', true], ['keeps', 1]]);
  await does('start');
  await does('room', -1);
  await does('writes', RETURNS, lines(words('a')));
  await world.pass(HOUR);
  assert.deepEqual([takers.note().trouble.lostFrom, takers.note().waits, takers.copies().filter(({ read }) => read).length], ['2026-12-16', 0, 0]);
  await does('unplugs', false);
  await world.pass(MINUTE);
  assert.equal((await kestrel.troubleOf('kestrel'))?.lostFrom, '2026-12-16');
  // The day has passed, and the file still stands: it may go at any moment.
  await world.pass(2 * DAY);
  assert.equal(takers.note().trouble.lostFrom, '2026-12-17');
  await does('room', 10_000);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().trouble.lostFrom], [['a'], undefined]);
});

/** A file that is whole, and still stands when there is no room. */
const STANDS = file(lines(words('z')), 'returns/three.jsonl');
test('at the floor it first lets go of what is here and stands in the file as well, and of nothing else', async () => {
  const [[begins, ends], [goes, on]] = [parts(words('c')), parts(words('d'))];
  const { world, does, ids, takers } = await open([file(lines(words('a')) + begins), file(lines(words('b')), 'returns/two.jsonl'), STANDS]);
  await does('start');
  await does('removes', 'returns/two.jsonl');
  await world.pass(MINUTE);
  await does('room', -10);
  await does('grows', RETURNS, ends + goes);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().trouble.lostFrom], [['z', 'b', 'a', 'c'], undefined]);
  assert.deepEqual(takers.copies().map(({ place, kept }) => [place, kept > 0]).toSorted(), [['one', true], ['three', true], ['two', false]]);
  // It is read on from its place, and not from the beginning.
  await does('grows', RETURNS, on);
  await does('room', 10_000);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.copies().length], [['z', 'b', 'a', 'c', 'd'], 3]);
});

test('at the floor the taker keeps a command that is held', async () => {
  const [[begins, more], [goesOn, ends]] = [parts(words('c')), parts(words('d'))];
  const { world, does, ids } = await open([file(lines(words('a'), command('b')) + begins), file(lines(words('x'), words('y')), 'returns/two.jsonl')]);
  await does('start');
  await does('grows', RETURNS, more + goesOn);
  await world.pass(MINUTE);
  await does('room', -10);
  await does('grows', RETURNS, ends);
  await world.pass(HOUR + MINUTE);
  assert.deepEqual(ids(), ['x', 'y', 'a', 'c', 'd', 'b']);
});

test('a full disk stops the taker and loses nothing, and the store hears of it', async () => {
  const [begins, ends] = parts(words('b'), command('c'));
  const { world, kestrel, does, ids, takers } = await open([file(lines(words('a')) + begins)]);
  await does('start');
  await does('full', true);
  await does('grows', RETURNS, ends);
  await world.pass(HOUR);
  assert.deepEqual([ids(), takers.faults, (await kestrel.troubleOf('kestrel'))?.lostFrom], [['a'], [], '2027-01-14']);
  await does('full', false);
  await world.pass(HOUR + MINUTE);
  assert.deepEqual(ids(), ['a', 'b', 'c']);
});

test('a conversation of no area stays where it is, and the store hears neither its folder nor a word of it, only the number', async () => {
  const { world, kestrel, does, ids, takers } = await open([file(lines(words('a', { cwd: '/work/garden' }))), file(lines(words('b', { cwd: '/work/garden' })), 'returns/two.jsonl'), file(lines(words('c')), 'returns/three.jsonl')]);
  await does('start');
  assert.deepEqual([ids(), ids('Studio'), takers.sent], [['c'], [], ['beat', ['c']]]);
  assert.deepEqual([await kestrel.troubleOf('kestrel'), takers.note().trouble], [{ ...CALM, stays: [{ why: 'no-area', conversations: 2 }] }, { ...CALM, ofNoArea: [{ folder: '/work/garden', conversations: 2 }], stays: [{ why: 'no-area', conversations: 2 }] }]);
  // The program deletes it, and then a card claims it.
  await does('removes', RETURNS);
  await world.pass(DAY);
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/work/garden'] } });
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids('Studio').toSorted(), takers.note().trouble.ofNoArea], [['a', 'b'], []]);
});

test('an area that does not have this computer bring gets nothing from it, and the note names the folder', async () => {
  const { does, ids, takers } = await open([file(lines(words('a')))], { 'Halden.json': { ...HALDEN, agents_on: ['mill'] }, 'Studio.json': STUDIO });
  await does('start');
  assert.deepEqual([ids(), takers.sent, takers.note().trouble], [[], ['beat'], { ...CALM, notHere: [{ folder: '/work/returns', conversations: 1 }], stays: [{ why: 'elsewhere', conversations: 1 }] }]);
});

test('a right that is taken away while things wait holds before the next delivery', async () => {
  const { world, kestrel, does, ids, takers } = await open([['unplugs', true], file(lines(words('a')))]);
  await does('start');
  await kestrel.card('Halden.json', { ...HALDEN, agents_on: [] });
  await does('unplugs', false);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.sent.filter((one) => one !== 'beat')], [[], []]);
  await kestrel.card('Halden.json', HALDEN);
  await kestrel.allows();
  await world.pass(2 * MINUTE);
  assert.deepEqual(ids(), ['a']);
});

test('a right that is taken away between two deliveries of one minute holds for the second', async () => {
  const many = Array.from({ length: 150 }, (_, n) => words(`m${n}`));
  const { world, kestrel, does, ids, takers } = await open([file(lines(...many))]);
  await does('holds');
  await does('start');
  await kestrel.card('Halden.json', { ...HALDEN, agents_on: ['mill'] });
  await does('releases');
  await world.pass(MINUTE);
  assert.deepEqual([takers.sent.filter((one) => one !== 'beat').map((one) => one.length), ids().length], [[100], 100]);
});

test('a conversation stays in the area that has it, also when a card gives its folder to another', async () => {
  const [[begins, ends], [goes, on]] = [parts(words('b')), parts(words('c'))];
  const { world, kestrel, does, ids } = await open([file(lines(words('a')) + begins)]);
  await does('start');
  await kestrel.card('Halden.json', { ...HALDEN, recognise: { folders: ['/work/garden'] } });
  await kestrel.card('Studio.json', { ...STUDIO, recognise: { folders: ['/work/returns'] } });
  await does('grows', RETURNS, ends + goes);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), ids('Studio')], [['a', 'b'], []]);
  // Now nobody claims the folder any more.
  await kestrel.card('Studio.json', STUDIO);
  await does('grows', RETURNS, on);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), ids('Studio')], [['a', 'b', 'c'], []]);
});

test('a conversation that goes on in another folder stays where it began, and an agent that it sent out goes with it', async () => {
  const { does, ids } = await open([file(lines(MODE, words('a'), words('b', { cwd: '/work/studio' }))), file(lines(words('c', { cwd: '/work/studio' })), 'returns/one/subagents/agent-1.jsonl')]);
  await does('start');
  assert.deepEqual([ids().toSorted(), ids('Studio')], [['+1', 'a', 'b', 'c'], []]);
});

test('while a conversation has not said its folder, an agent that it sent out waits with it', async () => {
  const [begins, ends] = parts(words('a'));
  const { world, does, ids } = await open([file(lines(MODE) + begins), file(lines(words('c', { cwd: '/work/studio' })), 'returns/one/subagents/agent-1.jsonl')]);
  await does('start');
  assert.deepEqual([ids(), ids('Studio')], [[], []]);
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual([ids().toSorted(), ids('Studio')], [['+1', 'a', 'c'], []]);
});

test('an agent whose conversation was deleted before the taker came goes by its own folder', async () => {
  const { does, ids } = await open([file(lines(words('c', { cwd: '/work/studio' })), 'returns/one/subagents/agent-1.jsonl')]);
  await does('start');
  assert.deepEqual(ids('Studio'), ['c']);
});

test('a line that is too long for a message is held and named, and what stands behind it goes on', async () => {
  const long = words('b', { message: { role: 'user', content: 'x'.repeat(10 * 1024 * 1024) } });
  const { world, does, ids, takers } = await open([file(lines(words('a'), long, words('c')))]);
  await does('start');
  assert.deepEqual([ids(), takers.note().trouble.tooLong], [['a', 'c'], 1]);
  const { length } = takers.sent;
  await world.pass(HOUR + MINUTE);
  assert.deepEqual(takers.sent.slice(length), Array(61).fill('beat'));
});

test('a line that only just fits a message goes alone', async () => {
  const long = words('b', { message: { role: 'user', content: 'x'.repeat(2 * 1024 * 1024) } });
  const { does, ids, takers } = await open([file(lines(words('a'), long, words('c')))]);
  await does('start');
  assert.deepEqual([ids(), takers.sent], [['a', 'b', 'c'], ['beat', ['a'], ['b'], ['c']]]);
});

test('a line that fits no message with what stands around it is sent once after each start', async () => {
  const content = (length: number) => words('b', { message: { role: 'user', content: 'x'.repeat(length) } });
  const long = content(10 * 1024 * 1024 + 1 - lines(content(0)).length);
  const { world, does, ids, takers } = await open([file(lines(words('a'), long, words('c')))]);
  const sent = () => takers.sent.filter((one) => one !== 'beat' && one.includes('a+1')).length;
  await does('start');
  await world.pass(2 * HOUR);
  assert.deepEqual([ids(), takers.note().trouble.tooLong, sent()], [['a', 'c'], 1, 1]);
  await does('kill');
  await does('start');
  await world.pass(2 * HOUR);
  assert.deepEqual([takers.note().trouble.tooLong, sent()], [1, 2]);
});

/** What each answer to a delivery makes of it: how many messages leave in the hour in which the store says nothing else, and that all is here a little later. */
const taken = (...things: string[]) => ({ said: 'taken', things: things.map((said) => ({ said })) }) as Heard;
const ANSWERS: [string, 'beat' | 'bring', Heard, number][] = [
  ['the clock is off', 'beat', { said: 'clock-off', ahead: 400_000 }, 0],
  ['nobody knows this key', 'beat', { said: 'no-key' }, 0],
  ['the key was taken back', 'beat', { said: 'key-taken-back', at: at.timestamp }, 0],
  ['this release is too old', 'beat', { said: 'too-old' }, 0],
  ['the store is too old', 'beat', { said: 'store-too-old' }, 0],
  ['somebody else answers', 'beat', { said: 'stranger' }, 0],
  ['no answer to a beat', 'beat', { said: 'away' }, 0],
  ['a call failed', 'beat', { said: 'failed' }, 0],
  ['the clock is off since the beat', 'bring', { said: 'clock-off', ahead: 400_000 }, 60],
  ['nobody knows this key any more', 'bring', { said: 'no-key' }, 60],
  ['the key was taken back since the beat', 'bring', { said: 'key-taken-back', at: at.timestamp }, 60],
  ['too old for a delivery', 'bring', { said: 'too-old' }, 60],
  ['the store is too old for a delivery', 'bring', { said: 'store-too-old' }, 60],
  ['somebody else answers a delivery', 'bring', { said: 'stranger' }, 60],
  ['no answer to a delivery', 'bring', { said: 'away' }, 60],
  ['a newer line spoke, again and again', 'bring', { said: 'beat-first' }, 120],
  ['no room for a delivery', 'bring', { said: 'later' }, 60],
];
for (const [what, to, heard, deliveries] of ANSWERS) {
  test(`nothing is lost and nothing hurries when the store says: ${what}`, async () => {
    const { world, does, ids, takers } = await open([file(lines(words('a'), words('b'))), file(lines(words('c')), 'returns/two.jsonl')]);
    await does('hears', to, heard, Infinity);
    await does('start');
    await world.pass(59 * MINUTE);
    assert.deepEqual([ids(), takers.sent.filter((one) => one !== 'beat').length, takers.faults], [[], deliveries, []]);
    await does('hears', to, heard, 0);
    await world.pass(MINUTE);
    assert.deepEqual(ids().toSorted(), ['a', 'b', 'c']);
  });
}

test('beat first: it says the beat and brings the same again at once', async () => {
  const { does, ids, takers } = await open([file(lines(words('a')))]);
  await does('hears', 'bring', { said: 'beat-first' }, 1);
  await does('start');
  assert.deepEqual([ids(), takers.sent], [['a'], ['beat', ['a'], 'beat', ['a']]]);
});

test('an answer that got lost costs nothing: the same goes again after the next beat, and stands once', async () => {
  const { world, kestrel, does, ids } = await open([file(lines(words('a'), MODE))]);
  await does('unplugs', true);
  await does('start');
  await kestrel.beat();
  await does('unplugs', false);
  await kestrel.breaks('after');
  await world.pass(MINUTE);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'a+1']);
});

test('things that are not taken now are held, and the others are not sent again', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'), words('b'), words('c')))]);
  await does('hears', 'bring', taken('here', 'later', 'unreadable'), 1);
  await does('start');
  assert.equal(takers.note().waits, lines(words('b')).length - 1);
  await world.pass(MINUTE);
  assert.deepEqual([takers.sent.filter((one) => one !== 'beat'), ids(), takers.note().waits], [[['a', 'b', 'c'], ['b']], ['b'], 0]);
});

test('a kind that the store does not know waits, one thing each minute asks for it, and then all of it goes', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'), words('b')))]);
  await does('hears', 'bring', taken('not-yet', 'not-yet'), 1);
  await does('start');
  await does('hears', 'bring', taken('not-yet'), 3);
  await world.pass(4 * MINUTE);
  assert.deepEqual([takers.sent.filter((one) => one !== 'beat'), ids()], [[['a', 'b'], ['a'], ['a'], ['a'], ['a'], ['b']], ['a', 'b']]);
});

test('what the store does not allow is asked for again after an hour, and keeps no other conversation waiting', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('c'))), file(lines(words('a'), words('b')), 'returns/two.jsonl')]);
  await does('hears', 'bring', taken('not-allowed', 'not-allowed'), 1);
  await does('start');
  assert.deepEqual(ids(), ['c']);
  await world.pass(59 * MINUTE);
  assert.deepEqual([ids(), takers.sent.filter((one) => one !== 'beat')], [['c'], [['a', 'b'], ['c']]]);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['c', 'a', 'b']);
});

test('one thing over which the store fails is found and held, and all others are here', async () => {
  const { world, kestrel, does, ids, takers } = await open([file(lines(words('a'), words('b'), words('c')))]);
  await kestrel.fault('writer', 'After the audit, b.', 'always');
  await does('start');
  await world.pass(10 * MINUTE);
  assert.deepEqual([ids(), takers.note().waits], [['a', 'c'], lines(words('b')).length - 1]);
  await kestrel.mend();
  // The store tries again each day what it put aside, and the taker each hour.
  await world.pass(DAY + HOUR);
  assert.deepEqual([ids(), takers.note().waits], [['a', 'c', 'b'], 0]);
});

test('a delivery that fails whenever one thing is in it: that thing is found and held, and all others are here', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a'), words('b'), words('c')))]);
  await does('hears', 'bring', { said: 'failed' }, Infinity, 'b');
  await does('start');
  await world.pass(10 * MINUTE);
  assert.deepEqual([ids(), takers.sent.filter((one) => one.includes('b') && one !== 'beat').length], [['a', 'c'], 3]);
  await does('hears', 'bring', { said: 'failed' }, 0);
  await world.pass(HOUR);
  assert.deepEqual([ids(), takers.note().waits], [['a', 'c', 'b'], 0]);
});

test('a message that the store finds too long is taken apart, and the one thing in it is named', async () => {
  const { does, ids, takers } = await open([file(lines(words('a'), words('b')))]);
  await does('hears', 'bring', { said: 'too-long' }, 2);
  await does('start');
  assert.deepEqual([ids(), takers.note().trouble.tooLong, takers.sent], [['b'], 1, ['beat', ['a', 'b'], ['a'], ['b']]]);
});

test('a long line and the long result of a command go one after the other when they do not fit together', async () => {
  const long = '\u00e9'.repeat(3_000_000);
  const { does, ids, takers } = await open([file(lines({ ...command('a', 'call-1'), message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: 'Bash', input: { command: long } }] } }, { ...result('b', 'call-1'), toolUseResult: { stdout: long } }))]);
  await does('start');
  assert.deepEqual([ids(), takers.note().waits, takers.note().trouble.tooLong], [['a', 'b'], 0, 0]);
});

test('set up anew, the taker reads everything again, and nothing stands twice', async () => {
  const { world, does, ids, takers } = await open([file(lines(MODE, MODE, words('a'), MODE, MODE, words('b'), MODE))]);
  await does('start');
  const before = ids();
  await does('kill');
  await does('loses');
  await does('start');
  await world.pass(MINUTE);
  assert.deepEqual([before, ids(), takers.note().waits], [['+1', '+2', 'a', 'a+1', 'a+2', 'b', 'b+1'], before, 0]);
});

test('a copy that the disk does not give back is read again from the file while that stands, and else is named', async () => {
  const { world, does, ids, takers } = await open([['unplugs', true], file(lines(words('a'))), file(lines(words('b')), 'returns/two.jsonl')]);
  await does('start');
  await does('spoils');
  await does('removes', 'returns/two.jsonl');
  await does('unplugs', false);
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids(), takers.note().trouble.unread, takers.faults], [['a'], 1, []]);
});

test('when nothing of its copy can be read any more, all files are read again, and somebody hears of it', async () => {
  const { does, ids, takers } = await open([file(lines(words('a')))]);
  await does('start');
  await does('kill');
  await does('breaks');
  await does('start');
  assert.deepEqual([ids(), takers.note().waits, takers.note().trouble.unread], [['a'], 0, 1]);
});

test('a folder that may not be opened for a while makes no file a deleted one', async () => {
  const [begins, ends] = parts(words('b'));
  const { world, does, ids, takers } = await open([file(lines(words('a')) + begins), file(lines(words('c')), 'elsewhere/two.jsonl')]);
  await does('start');
  await does('shuts', 'returns/');
  await world.pass(MINUTE);
  assert.equal(takers.note().trouble.unread, 1);
  await does('opens');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual([ids().toSorted(), takers.copies().length, takers.note().trouble.unread], [['a', 'b', 'c'], 2, 0]);
});

test('a file that may not be opened is named, and read as soon as it may', async () => {
  const { world, does, ids, takers } = await open([file(lines(words('a')))]);
  await does('shuts', RETURNS);
  await does('start');
  assert.deepEqual([ids(), takers.note().trouble.unread], [[], 1]);
  await does('opens');
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a']);
});

/** A card that names nothing as its own. When it is the only one, everything is Halden's. */
const ALONE = { area: 1, name: 'Halden', agents_on: ['this computer'] };

test('a card whose file is misnamed counts as one that cannot be read, so no other area gets what may be its own', async () => {
  for (const name of ['Studio.json.txt', 'Studio.JSON', 'Studio.json~']) {
    const { world, kestrel, does, ids, takers } = await open([file(lines(words('a', { cwd: '/ada/studio' })))], { 'Halden.json': ALONE, [name]: STUDIO });
    await does('start');
    await world.pass(HOUR);
    assert.deepEqual([ids(), takers.note().trouble], [[], { ...CALM, unsure: [{ folder: '~/studio', conversations: 1 }], stays: [{ why: 'unsure', conversations: 1 }] }], name);
    await kestrel.uncard(name);
    await world.pass(2 * MINUTE);
    assert.deepEqual(ids(), ['a'], name);
  }
});

test('a card that is gone for a moment while somebody replaces it gives nothing of its own to another area', async () => {
  // By each line of House Rules: the only card, the card of this computer, a word, and a folder around the other one.
  for (const [what, studio] of Object.entries({ 'no other card': {}, computer: { computers: ['this computer'] }, word: { words: ['returns'] }, folder: { folders: ['/work'] } })) {
    const { world, kestrel, does, ids, takers } = await open([], { 'Halden.json': { ...ALONE, workspace_folder: '/work/returns' }, 'Studio.json': { ...STUDIO, recognise: studio } });
    await does('start');
    await kestrel.uncard('Halden.json');
    await does('writes', RETURNS, lines(words('a')));
    await world.pass(MINUTE);
    assert.deepEqual([ids('Studio'), takers.note().trouble], [[], CALM], what);
    await kestrel.card('Halden.json', { ...ALONE, workspace_folder: '/work/returns' });
    await world.pass(2 * MINUTE);
    assert.deepEqual([ids(), ids('Studio')], [['a'], []], what);
  }
});

test('cards that the disk lists in another order are the same cards, and nothing waits for them', async () => {
  const { world, kestrel, does, ids } = await open([], { 'Halden.json': HALDEN, 'Studio.json': STUDIO });
  await does('start');
  await world.pass(2 * MINUTE);
  await kestrel.uncard('Halden.json');
  await kestrel.card('Halden.json', HALDEN);
  await does('writes', RETURNS, lines(words('a')));
  await world.pass(MINUTE);
  assert.deepEqual([ids(), ids('Studio')], [['a'], []]);
});

test('a taker that starts while a card is gone for a moment gives nothing away either, and its first look ever decides nothing', async () => {
  const cards = { 'Halden.json': HALDEN, 'Studio.json': { ...STUDIO, recognise: { computers: ['this computer'] } } };
  for (const knows of [true, false]) {
    const { world, kestrel, does, ids } = await open([file(lines(words('a')))], cards, knows);
    await kestrel.uncard('Halden.json');
    for (let n = 0; n < 3; n++) {
      await does('start');
      await world.pass(10);
      await does('kill');
    }
    await kestrel.card('Halden.json', HALDEN);
    await does('start');
    assert.deepEqual([ids(), ids('Studio')], [[], []]);
    await world.pass(2 * MINUTE);
    assert.deepEqual([ids(), ids('Studio')], [['a'], []]);
  }
});

test('a conversation that an area has already goes on while the cards change', async () => {
  const [begins, ends] = parts(words('b'));
  const { world, kestrel, does, ids } = await open([file(lines(words('a')) + begins)]);
  await does('start');
  await kestrel.uncard('Studio.json');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['a', 'b']);
});

test('a folder behind a link is known on both sides of it, whether the card says the link or the conversation does, and when nothing stands there any more', async () => {
  const studio = { ...STUDIO, recognise: { computers: ['this computer'] } };
  for (const [card, cwd] of [['~/returns', '/big disk/returns/shelves'], ['/big disk/returns', '/ada/returns/shelves']]) {
    const { world, does, ids } = await open([['links', '/ada/returns', '/big disk/returns'], file(lines(words('a', { cwd })))], { 'Halden.json': { ...HALDEN, recognise: { folders: [card] } }, 'Studio.json': studio });
    await does('start');
    await world.pass(MINUTE);
    assert.deepEqual([ids(), ids('Studio')], [['a'], []], card);
  }
});

test('the store hears why a conversation waits: no area, no folder, or a card that names something nobody can look at here', async () => {
  const { does, takers } = await open([
    file(lines(MODE), 'returns/none.jsonl'),
    file(lines(words('a', { cwd: '/ada/sketches/shelves' }))),
    file(lines(words('b', { cwd: '/ada' })), 'returns/two.jsonl'),
    file(lines(words('c', { cwd: '/adamant' })), 'returns/three.jsonl'),
  ]);
  await does('start');
  const told = ['/adamant', '~', '~/sketches/shelves'].map((folder) => ({ folder, conversations: 1 }));
  const { trouble } = takers.note();
  const byFolder = (a: { folder: string }, b: { folder: string }) => a.folder < b.folder ? -1 : 1;
  assert.deepEqual({ ...trouble, ofNoArea: trouble.ofNoArea.toSorted(byFolder) }, { ...CALM, ofNoArea: told, noFolder: 1, stays: [{ why: 'no-area', conversations: 3 }, { why: 'no-folder', conversations: 1 }] });
  const beside = await open([file(lines(words('a'))), ['repository', '/work/returns', 'closed']], { 'Halden.json': HALDEN, 'Studio.json': { ...STUDIO, recognise: { repositories: ['studio/*'] } } });
  await beside.does('start');
  assert.deepEqual([beside.ids(), beside.takers.note().trouble], [[], { ...CALM, unsure: [{ folder: '/work/returns', conversations: 1 }], stays: [{ why: 'unsure', conversations: 1 }] }]);
});

test('that the program has no folder where it should be is a trouble, and not a quiet day', async () => {
  const { world, kestrel, does, takers } = await open();
  await does('start');
  assert.deepEqual([(await kestrel.troubleOf('kestrel'))?.missing, takers.note().trouble], [['claude-code'], { ...CALM, missing: ['claude-code'] }]);
  await does('writes', RETURNS, lines(words('a')));
  await world.pass(MINUTE);
  assert.deepEqual(takers.note().trouble, CALM);
});

test('a program that keeps its conversations for more days than there are does not end the taker at the floor', async () => {
  for (const days of [1e300, Infinity]) {
    const { world, kestrel, does, takers } = await open([['keeps', days], ['room', -1], file(lines(words('a')))]);
    await does('start');
    await world.pass(MINUTE);
    assert.deepEqual([takers.faults, (await kestrel.troubleOf('kestrel'))?.lostFrom, takers.sent], [[], '9999-12-31', ['beat', 'beat']]);
  }
});

test('on a full disk the taker says so at each start, and lets go of what it may as soon as that can be noted', async () => {
  const [begins, ends] = parts(words('b'));
  const { world, kestrel, does, ids, takers } = await open([file(lines(words('a')) + begins), STANDS]);
  await does('start');
  await does('room', -1);
  await does('full', true);
  await does('grows', RETURNS, ends);
  for (let n = 0; n < 2; n++) {
    await does('kill');
    await does('start');
    assert.deepEqual([takers.faults, (await kestrel.troubleOf('kestrel'))?.lostFrom, takers.note().trouble.lostFrom, takers.lives()], [[], '2027-01-14', '2027-01-14', true]);
  }
  await does('full', false);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().trouble], [['z', 'a', 'b'], CALM]);
});

test('room that could not be given back to the disk is given back at a later look', async () => {
  const [begins, ends] = parts(words('b'));
  const { world, does, ids, takers } = await open([file(lines(words('a')) + begins), STANDS]);
  await does('start');
  await does('room', -1);
  await does('full', 'to shrink');
  await does('grows', RETURNS, ends);
  await world.pass(HOUR);
  assert.deepEqual([ids(), takers.faults, takers.note().trouble.lostFrom], [['z', 'a'], [], '2027-01-14']);
  await does('full', false);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().trouble], [['z', 'a', 'b'], CALM]);
});

test('empty lines are no lines, change no id, and nothing of them waits', async () => {
  const [begins, ends] = parts(MODE);
  const { world, does, ids, takers } = await open([file(`\n${lines(words('a'))}\n\n${lines(MODE)}\n\n${begins}`)]);
  await does('start');
  assert.deepEqual([ids(), takers.note().waits], [['a', 'a+1'], begins.length]);
  await does('grows', RETURNS, `${ends}\n\n`);
  await world.pass(MINUTE);
  assert.deepEqual([ids(), takers.note().waits], [['a', 'a+1', 'a+2'], 0]);
});

test('half a line of a deleted file is brought while another folder may not be opened, and one in that folder waits', async () => {
  const half = '{"type":"user","te';
  const { world, does, ids, takers } = await open([file(`${lines(words('a'))}${half}`), file(`${lines(words('b'))}${half}`, 'garden/two.jsonl'), file(`${lines(words('c'))}${half}`, 'garden-old/three.jsonl'), file(lines(words('d')), 'open/four.jsonl')]);
  await does('start');
  await does('shuts', 'garden/');
  await does('removes', RETURNS);
  await does('removes', 'garden-old/three.jsonl');
  await world.pass(MINUTE);
  assert.deepEqual([ids().toSorted(), takers.note().waits, takers.note().trouble.unread], [['a', 'a+1', 'b', 'c', 'c+1', 'd'], half.length, 1]);
});

test('of a damaged copy the lines are counted that stand nowhere else, also when its file was written anew meanwhile', async () => {
  const [begins, ends] = parts(words('b'), MODE, words('c'));
  const { world, does, ids, takers } = await open([file(lines(words('a')) + begins), file(lines(words('d'), words('e')), 'returns/two.jsonl')]);
  await does('unplugs', true);
  await does('start');
  await does('grows', RETURNS, ends);
  await world.pass(MINUTE);
  await does('spoils');
  await does('writes', RETURNS, lines(words('x')));
  await does('unplugs', false);
  await world.pass(3 * MINUTE);
  const { waits, trouble } = takers.note();
  assert.deepEqual([ids().toSorted(), trouble, waits], [['d', 'e', 'x'], { ...CALM, unread: 4 }, lines(words('a'), words('b'), MODE, words('c')).length]);
});

test('a call that goes over the line is one beside which a kill counts, though the disk shows nothing of it, also when it fails', async () => {
  const beaten = Promise.withResolvers<void>();
  const clock = { now: () => LAPTOP.firstDay, later: () => () => {} };
  const taker = openTaker({ name: 'kestrel', home: '/ada', clock, cards: {}, hangUp: () => {}, line: {
    beat: () => { beaten.resolve(); return Promise.reject(new Error('the line broke')); },
    bring: async () => ({ said: 'away' }),
    file: async () => ({ said: 'away' }),
  } });
  const changes = taker.changes();
  await taker.moves.start();
  await beaten.promise;
  while (!taker.faults.length) await undefined;
  assert.deepEqual(changes.at(-1), taker.steps());
});

/** One hour in which much happens, with a kill at each step of the taker, before the step reached the disk or the store and after it. */
const LATER = parts(result('c', 'call-b'), MODE, command('d'));
const HAPPENS: Does[] = [
  file(lines(MODE, words('a'), MODE, command('b'), MODE) + LATER[0]),
  file(lines(words('g', { cwd: '/work/garden' })), 'garden/three.jsonl'),
];
async function hour(kill?: { at: number; how: 'before' | 'after' }) {
  const { world, does, takers, ids } = await open(HAPPENS);
  /** Whoever killed it starts it again before anything else happens. */
  const revived = async () => { if (!takers.lives()) await does('start'); };
  if (!kill) takers.changes();
  if (kill) await does('kill', kill.at, kill.how);
  await does('start');
  await revived();
  await does('grows', RETURNS, LATER[1] + HALF);
  await world.pass(MINUTE);
  await revived();
  await does('writes', RETURNS, lines(words('e'), MODE));
  await world.pass(MINUTE);
  await revived();
  const [steps, kills] = [takers.steps(), kill ? [] : [...takers.changes()]];
  await does('removes', RETURNS);
  await world.pass(HOUR + MINUTE);
  await revived();
  return { steps, kills, ids: ids().toSorted(), studio: ids('Studio'), waits: takers.note().waits, faults: takers.faults };
}

test('a card that came a minute ago and is gone for a moment gives nothing of its own to another area', async () => {
  for (const again of [false, true]) {
    const { world, kestrel, does, ids } = await open([], { 'Halden.json': ALONE });
    await does('start');
    await kestrel.card('Studio.json', STUDIO);
    await kestrel.allows();
    if (again) await does('kill');
    if (again) await does('start');
    await world.pass(MINUTE);
    await kestrel.uncard('Studio.json');
    await does('writes', RETURNS, lines(words('a', { cwd: '/work/studio' })));
    await world.pass(MINUTE);
    await kestrel.card('Studio.json', STUDIO);
    await world.pass(2 * MINUTE);
    assert.deepEqual([ids(), ids('Studio')], [[], ['a']]);
  }
});

// Last in the file: it takes the longest, and a planted fault is over at the first test that says its words.
test('killed at any step, the taker loses nothing and nothing stands twice', async () => {
  const { steps, kills, ...whole } = await hour();
  assert.deepEqual([whole.ids, whole.studio, whole.faults], [['+1', 'a', 'a+1', 'b', 'b+1', 'c', 'c+1', 'd', 'd+1', 'e', 'e+1'], [], []]);
  assert.ok(steps > 40 && kills.length > 20);
  // Beside every other step the same is on the disk and in the store as beside one of these.
  for (const death of deathsAt(kills)) {
    const { steps: _, kills: __, ...one } = await hour(death);
    assert.deepEqual({ ...death, ...one }, { ...death, ...whole });
  }
});
