import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

const MINUTE = 60;
const UNKNOWN = 'Nobody could look: it is not known which area this conversation belongs to. The person names its folder on a card. This does not mean there is nothing.';
type Printed = { code: number; text: string };

/** Kestrel with a thread of T3 in each of Halden and Studio, all of it brought. */
async function open() {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const does = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  for (const project of PROJECTS) await does('t3', 'project', ...project);
  await kestrel.taker('start');
  await world.pass(MINUTE);
  for (const [thread, project, text] of [['one', 'returns', 'When does the pilot start?'], ['poster', 'studio', 'The poster needs another blue.']]) {
    await does('t3', 'thread', thread, project, 'The pilot');
    await does('t3', 'says', thread, `asks ${thread}`, text);
  }
  await world.pass(3 * MINUTE);
  await kestrel.beat('mill');
  const types = async (who: Parameters<typeof kestrel.types>[0], ...typed: string[]) => (await kestrel.types(who, ...typed)).said as Printed;
  const inThread = (place: string) => (...typed: string[]) => types({ conversations: [{ source: 't3', place }] }, ...typed);
  return { world, kestrel, types, inThread };
}

test('an agent finds and opens by a line in its terminal, also with --whole and the key behind it, in the area of its own conversation alone', async () => {
  const { inThread } = await open();
  const [halden, studio] = [inThread('one'), inThread('poster')];
  const found = await halden('find', 'pilot', 'start');
  assert.equal(found.code, 0);
  assert.match(found.text, /^Looked through Halden up to .*\n.*When does the pilot start\?/s);
  assert.doesNotMatch(found.text, /could not be read/);
  const [key] = /ke-[a-z0-9]{10}/.exec(found.text)!;
  const page = await halden('read', key!, '--before', '5', '--after=5');
  assert.deepEqual([page.code, page.text.includes('When does the pilot start?')], [0, true]);
  // Read with --whole and the key behind it, or the other way round, it begins at the first entry.
  for (const line of [['--whole', key!], [key!, '--whole']]) assert.equal((await halden('read', ...line)).code, 0);
  // In another area the same line has the words of one that was invented.
  const [its, none] = [await studio('read', key!), await studio('read', `${key!.slice(0, 3)}0000000000`)];
  assert.deepEqual([its.code, its.text.replace(key!, 'KEY')], [2, none.text.replace(/\S{3}0{10}/, 'KEY')]);
  const nothing = await studio('find', 'start', '--by', 'words');
  assert.deepEqual([nothing.code, nothing.text.split('\n').includes('Nothing here holds this word: start.')], [0, true]);
});

test('an agent that does not say in which conversation it works, and a terminal where there are two areas, hear of no area', async () => {
  const { types } = await open();
  for (const who of ['an agent', "nobody's"] as const) assert.deepEqual(await types(who, 'find', 'pilot'), { code: 1, text: UNKNOWN });
});

test('where there is one area alone a terminal has it, and an agent without a conversation still has none', async () => {
  const { world, kestrel, types } = await open();
  await kestrel.uncard('Studio.json');
  await world.pass(3 * MINUTE);
  const found = await types("nobody's", 'find', 'pilot');
  assert.deepEqual([found.code, found.text.includes('When does the pilot start?')], [0, true]);
  assert.deepEqual(await types('an agent', 'find', 'pilot'), { code: 1, text: UNKNOWN });
});

test('the exit code says how far it looked, and that a question was typed wrong', async () => {
  const { kestrel, inThread } = await open();
  const types = inThread('one');
  for (const [typed, line] of Object.entries({
    '--autor Lena': 'There is no filter "autor". There are: who, name, source, collection, computer, project, day, from, to, as-of.',
    '--limit': 'A question asks for 1 to 50 results.', '--limit many': 'A question asks for 1 to 50 results.', '--limit 51': 'A question asks for 1 to 50 results.',
  })) assert.deepEqual(await types('find', 'pilot', ...typed.split(' ')), { code: 2, text: line });
  assert.deepEqual(await types('read', 'ha-0000000000', '--before', 'some'), { code: 2, text: 'A page is asked for with a key, or with --next, and with whole numbers of entries.' });
  const help = await types('help');
  assert.deepEqual([help.code, help.text.split('\n').length], [0, 27]);
  for (const typed of [[], ['find'], ['read'], ['read', 'one', 'two'], ['forget', 'all'], ['open', 'waiting', 'Studio'], ['join', 'harbor'], ['computers'], ['older'], ['older', 'whose', 'propose'], ['computers', 'add', 'wren']]) assert.deepEqual(await types(...typed), { code: 2, text: help.text });
  const { looked, area, lines } = JSON.parse((await types('find', 'pilot', '--json')).text) as Record<string, unknown>;
  assert.deepEqual([looked, area, lines], ['through', 'Halden', undefined]);
  await kestrel.beat('mill', kestrel.now(), { ofNoArea: [], unsure: [], noFolder: 0, missing: [], tooLong: 0, unread: 0, t3: { why: 'changed' } });
  assert.equal((await types('find', 'pilot')).code, 3);
});

test('before-you-ask takes one question and the words behind --words, and says what to do when nobody could look', async () => {
  const { inThread } = await open();
  const types = inThread('one');
  const heard = await types('before-you-ask', 'When is the pilot?', '--words', 'pilot', 'store');
  assert.deepEqual([heard.code, heard.text.includes('WHAT THEY SAID ABOUT THIS')], [0, true]);
  assert.equal((await types('before-you-ask', 'When', 'is', '--words', 'pilot')).code, 2);
  const lost = await (await open()).types('an agent', 'before-you-ask', 'When is the pilot?');
  assert.equal(lost.code, 1);
  assert.equal(lost.text.split('\n').at(-1), 'They may have said it before. Ask them, or try again later.');
});
