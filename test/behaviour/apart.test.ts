import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACHED, RESULTS } from '../../sim/taker.ts';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';
import { goesApart } from '../../src/store/records/domain/apart.ts';
import { holdsIdNumber, idNumbers } from '../../src/store/records/domain/id-numbers.ts';
import { sumOf as sumOfBytes } from '../../src/taker/bringing/offers.ts';

const HOUR = 60 * 60;
/** The example that every description of the Polish number gives, and one of the form of the British one. They are nobody's. */
const [ID, BRITISH] = ['44051401359', 'AB123456C'];
/** Of one town, so they begin alike, and the last one passes the check of a Polish number by chance. */
const TELEPHONES = ['44051401350', '44051401351', '44051401352', '44051401353', ID];

const LOOKED: [string, boolean, string][] = [
  ['a Polish number alone', true, `It is ${ID}.`],
  ['one in a table', true, `name,number\nLena Brandt,${ID}\n`],
  ['one between the signs of JSON, twice', true, JSON.stringify(JSON.stringify({ rows: `\n${ID}\t"${ID}"` }))],
  ['one in the colours of a terminal', true, `\u001b[32m${ID}\u001b[0m`],
  ['one in the colours of a terminal, in JSON', true, JSON.stringify(`\u001b[1m${ID}\u001b[0m`)],
  ['one in a text of two bytes for each sign', true, [...`it is ${ID}`].join('\0')],
  ['one with a gap behind the birthday', true, '440514 01359'],
  ['one with a gap behind each digit, and its word far before', true, `PESEL${' .'.repeat(900)} 4 4 0 5 1 4 0 1 3 5 9`],
  ['one among wrong ones, and its word behind', true, `${TELEPHONES.join('\n')}\n${'.'.repeat(900)} pesel`],
  ['two that are right, among numbers that begin otherwise', true, `${ID}\n48123456789\n${ID}`],
  ['somebody born after 1999', true, 'It is 02270803624.'],
  ['a British number', true, `Lena has ${BRITISH}.`],
  ['a British number with gaps', true, 'Lena has AB 12 34 56 C.'],
  ['a British one in small letters, and its word', true, 'national insurance: ab-12-34-56-c'],
  ['a Polish number with a wrong check', false, 'It is 44051401358, and its word is PESEL.'],
  ['a Polish number of a day that no month has', false, 'It is 44053201353, and its word is PESEL.'],
  ['a list of telephone numbers', false, TELEPHONES.join('\n')],
  ['a telephone number of another country', false, `Call +${ID}.`],
  ['a part of a longer number', false, `${ID}0 and 1${ID}`],
  ['a part of a checksum', false, `a${ID}b`],
  ['a part of a decimal number', false, `0.${ID} and ${ID}.5`],
  ['a British number that nobody gets', false, 'It is QQ123456C, for the national insurance.'],
  ['a British number with a letter too far', false, 'The part is AB123456E.'],
  ['a British number in small letters without its word', false, 'The part is ab123456c.'],
  ['eleven zeros', false, `PESEL ${'0'.repeat(11)}`],
];
for (const [what, is, text] of LOOKED) {
  test(`${is ? 'an ID number is seen' : 'what is no ID number is left alone'}: ${what}`, () => {
    assert.equal(holdsIdNumber(text), is);
    for (const step of [1, 7]) {
      const pieces = idNumbers();
      for (let at = 0; at < text.length; at += step) pieces.take(text.slice(at, at + step), at + step >= text.length);
      assert.equal(pieces.found(), is, `in pieces of ${step}`);
    }
  });
}

test('a million signs without a gap are looked through like any others, whatever they are', () => {
  for (const sign of ['numer', 'numer ', 'NI', 'AB12', '1', '1 ', '\\', '\\u001b[', '\u001b[1', ' ', 'national ', 'a']) assert.equal(holdsIdNumber(sign.repeat(1e6 / sign.length)), false);
});

type Fields = Record<string, unknown>;
type Kestrel = ReturnType<Awaited<ReturnType<typeof openWorld>>['on']>;
type Page = { results?: { key: string }[]; entries?: { key: string }[]; next?: string; lines: string[] };
const at = (minute: number) => new Date(Date.parse('2026-12-11T13:00:00Z') + minute * 60_000).toISOString();
const line = (id: string, minute: number, fields: Fields, more: Fields = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: at(minute), text: JSON.stringify({ uuid: id, sessionId: 'returns', timestamp: at(minute), ...fields }), ...more });
const person = (id: string, minute: number, content: unknown, more?: Fields) => line(id, minute, { type: 'user', message: { role: 'user', content } }, more);
const calls = (id: string, minute: number, call: string, command: string, more?: Fields) => line(id, minute, { type: 'assistant', message: { role: 'assistant', id: `m ${id}`, content: [{ type: 'tool_use', id: call, name: 'Bash', input: { command } }] } }, more);
const gives = (id: string, minute: number, call: string, content: string, more?: Fields) => person(id, minute, [{ type: 'tool_result', tool_use_id: call, content }], more);
const idsOf = (all: { id: string }[]) => all.map(({ id }) => id);

const ASKS = person('asks', 1, 'Who drives the forklift?');
const COUNTS = calls('counts', 2, 'c1', 'wc shelves');
const COUNTED = gives('counted', 2, 'c1', 'Seven shelves.');
const LISTS = calls('lists', 3, 'c2', 'cat drivers.csv');
const LISTED = gives('listed', 4, 'c2', `Lena Brandt,${ID},drives the forklift`);
const LATER = person('later', 5, 'Then count the forklift too.');

async function open() {
  const world = await openWorld(LAPTOP);
  const kestrel = world.on('kestrel');
  for (const computer of ['kestrel', 'mill']) await kestrel.beat(computer);
  return {
    world, kestrel,
    /** All of them in one delivery. */
    bring: async (...things: ReturnType<typeof line>[]) => {
      assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here'));
      await world.pass(5);
    },
    ordinary: () => idsOf(kestrel.held('Halden')),
    apart: () => idsOf(kestrel.apart('Halden').held).toSorted(),
  };
}

const NEVER_WAS = 'ha-0000000000';
/** Everything that an agent can ask for with these words, and with the key of what lies apart. What is by chance in an answer is left out. */
async function hears(kestrel: Kestrel, key: string) {
  const heard: string[] = [];
  const keys = new Set([key]);
  const ask = async (question: object) => {
    const said = (await kestrel.ask('Halden', question, { conversations: [{ source: 'claude-code', place: 'returns' }] })).said as Page;
    const marks = /<<outside (\w+)>>/.exec(said.lines?.join('\n') ?? '')?.[1] ?? 'none';
    heard.push(JSON.stringify([question, said]).replaceAll(marks, 'MARK').replaceAll(said.next ?? 'none', 'NEXT').replaceAll(key, 'KEY').replaceAll(NEVER_WAS, 'KEY'));
    for (const one of [...said.results ?? [], ...said.entries ?? []]) keys.add(one.key);
    return said;
  };
  for (const words of [['forklift'], ['drivers.csv'], ['cat'], ['Lena'], ['shelves'], [ID], [ID.slice(0, 6)], ['drives', 'forklift']]) await ask({ words });
  await ask({ words: ['forklift'], limit: 1 });
  for (const one of keys) for (const how of [{}, { whole: true }, { exact: true }]) for (let page = await ask({ read: one, ...how }); page.next;) page = await ask({ next: page.next });
  return heard;
}

/** What came is told, and what of it goes apart. An archive to which that never came gives every answer alike, by sentence 8 of the architecture. */
async function soundsLikeNothing(rest: ReturnType<typeof line>[][], all: ReturnType<typeof line>[][], restarts = false) {
  const [without, having] = [await open(), await open()];
  for (const things of rest) await without.bring(...things);
  for (const things of all) await having.bring(...things);
  if (restarts) {
    await having.kestrel.kill('writer', 'after');
    await having.bring(ASKS);
    for (const { world } of [having, without]) await world.pass(60);
  }
  assert.deepEqual([having.ordinary(), having.kestrel.log], [without.ordinary(), restarts ? ['a helper ended'] : []]);
  const { key } = having.kestrel.apart('Halden').held[0] as unknown as { key: string };
  assert.deepEqual(await hears(having.kestrel, key), await hears(without.kestrel, NEVER_WAS));
  assert.ok(![having.kestrel.held('Halden'), await hears(having.kestrel, key)].some((one) => JSON.stringify(one).replaceAll(`"${ID}"`, '').includes(`${ID},`)));
  return having;
}

test('sentence 8: a command an hour old goes apart with its result, and every answer is that of an archive to which neither ever came', async () => {
  const { bring, kestrel, world, ordinary, apart } = await open();
  await bring(ASKS, COUNTS, COUNTED, LISTS);
  await world.pass(HOUR);
  const { key } = kestrel.held('Halden').find(({ id }) => id === 'lists') as unknown as { key: string };
  assert.ok((await hears(kestrel, key)).some((one) => one.includes('ran a command: cat drivers.csv')));
  await bring(LISTED);
  await bring(LATER);
  assert.deepEqual([ordinary(), apart()], [['asks', 'counts', 'counted', 'later'], ['listed', 'lists']]);
  await soundsLikeNothing([[ASKS, COUNTS, COUNTED], [LATER]], [[ASKS, COUNTS, COUNTED, LISTS], [LISTED], [LATER]]);
});

test('sentence 8 holds too when command and result come together, when the writer starts anew, and when both come again', async () => {
  const together = await soundsLikeNothing([[ASKS, COUNTS, COUNTED], [LATER]], [[ASKS, COUNTS, COUNTED, LISTS, LISTED], [LATER]]);
  assert.ok(together.kestrel.held('Halden').every(({ part, packed }) => part === 1 && !packed), 'the command never stood with the rest, so no file was written anew');
  const { bring, ordinary, apart } = await soundsLikeNothing([[ASKS, COUNTS, COUNTED], [LATER]], [[ASKS, COUNTS, COUNTED, LISTS], [LISTED], [LATER]], true);
  await bring(LISTS, LISTED);
  await bring(LISTS);
  assert.deepEqual([ordinary(), apart()], [['asks', 'counts', 'counted', 'later'], ['listed', 'lists']]);
});

test('sentence 8 holds too when the command comes behind its result, and when nothing else is in the conversation', async () => {
  await soundsLikeNothing([[ASKS]], [[ASKS], [LISTED], [LISTS]]);
  await soundsLikeNothing([[person('asks', 1, 'Who?', { place: 'audit' })]], [[person('asks', 1, 'Who?', { place: 'audit' }), LISTS], [LISTED]]);
});

test('the same call in another conversation stays where it is', async () => {
  const { bring, ordinary, apart } = await open();
  await bring(calls('other', 3, 'c2', 'ls', { place: 'audit' }), LISTS);
  await bring(LISTED);
  assert.deepEqual([ordinary(), apart()], [['other'], ['listed', 'lists']]);
});

for (const how of ['before', 'done', 'after'] as const) {
  test(`a writer that is killed over the result, ${how}, leaves nothing half done: it comes again, and command and result lie apart once`, async () => {
    const { world, bring, kestrel, ordinary, apart } = await open();
    await bring(ASKS, LISTS);
    await kestrel.kill('writer', how);
    await kestrel.bring([LISTED]);
    await world.pass(60);
    await bring(LISTED);
    assert.deepEqual([ordinary(), apart(), kestrel.killed], [['asks'], ['listed', 'lists'], ['writer']]);
  });
}

for (const what of ['index', 'records', 'register', 'file'] as const) {
  test(`while the disk of the store has no room for the ${what}, a result is not said to be here before its command is out`, async () => {
    const { world, bring, kestrel, ordinary, apart } = await open();
    await bring(ASKS, LISTS);
    await kestrel.fill(what, 1);
    const { said } = await kestrel.bring([LISTED]) as { said: string[] };
    if (said[0] === 'here') assert.deepEqual(ordinary(), ['asks']);
    await world.pass(60);
    await bring(LISTED);
    assert.deepEqual([ordinary(), apart(), kestrel.toFail()], [['asks'], ['listed', 'lists'], 0]);
  });
}

test('a message keeps its place whatever it says, and a list of telephone numbers is an ordinary result', async () => {
  const { bring, ordinary, apart } = await open();
  await bring(person('tells', 1, `Hers is ${ID}.`), LISTS, gives('listed', 4, 'c2', TELEPHONES.join('\n')));
  assert.deepEqual([ordinary(), apart()], [['tells', 'lists', 'listed'], []]);
  assert.deepEqual(['mail', 'teams', 'documents'].map((source) => goesApart({ source, text: `Hers is ${ID}.` })), [false, false, true]);
});

test('what was said beside a command counts for the message and not for the command, and a number in the command counts', async () => {
  const beside = (id: string, said: string, command: string) => line(id, 1, { type: 'assistant', message: { role: 'assistant', id, content: [{ type: 'text', text: said }, { type: 'tool_use', id: `call of ${id}`, name: 'Bash', input: { command } }] } });
  const { bring, ordinary, apart } = await open();
  await bring(beside('says', `Hers is ${ID}, "I think".\nI look.`, 'cat drivers.csv'), beside('looks', 'I look.', `grep ${ID} drivers.csv`));
  assert.deepEqual([ordinary(), apart()], [['says'], ['looks']]);
});

test('what a command printed that the person typed, thinking, a named file and a line that nobody can read go apart', async () => {
  const { bring, ordinary, apart } = await open();
  await bring(
    person('printed', 1, `<bash-stdout>${ID}</bash-stdout><bash-stderr></bash-stderr>`),
    line('thinks', 2, { type: 'assistant', message: { role: 'assistant', id: 'm', content: [{ type: 'thinking', thinking: `Hers is ${ID}.`, signature: 'c2ln' }] } }),
    line('named', 3, { type: 'attachment', attachment: { type: 'file', filename: 'drivers.csv', content: { type: 'text', file: { filePath: 'drivers.csv', content: `Lena,${ID}` } } } }),
    { ...ASKS, id: 'torn', text: `{"type":"user","message":{"content":"Hers is ${ID}` },
  );
  assert.deepEqual([ordinary(), apart()], [[], ['named', 'printed', 'thinks', 'torn']]);
});

/** Kestrel with a thread of T3 in Halden, whose taker runs. */
async function withT3() {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const does = async (...acts: unknown[][]) => { for (const act of acts) await (kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>)('t3', ...act); };
  await does(...PROJECTS.map((one) => ['project', ...one]), ['thread', 'one', 'returns', 'The pilot'], ['session', 'one', 'claude-1', SESSION], ['says', 'one', 'asks', 'Who drives the forklift?']);
  await kestrel.taker('start');
  await world.pass(120);
  const rows = (all: { id: string }[]) => idsOf(all).filter((id) => /list|gives/.test(id));
  return { world, kestrel, does, minutes: (n = 2) => world.pass(n * 60), ordinary: () => rows(kestrel.held('Halden')), apart: () => rows(kestrel.apart('Halden').held) };
}
const SESSION = '5c1e0000-0000-4000-8000-000000000001';
const REST = `${RESULTS}/returns/${SESSION}/tool-results/rest.txt`;
const runs = (output: string, more: Fields = {}) => ['entry', 'one', 'list', 'command_execution', { input: 'cat drivers.csv', output, ...more }];
const sumOf = (text: string) => sumOfBytes(Buffer.from(text, 'latin1'));

test('a command of T3 with an ID number in its result, or only in the file that T3 names for the rest of it, goes apart with that file', async () => {
  const LONG = `${'Shelf after shelf.\n'.repeat(3000)}Lena Brandt,${ID}\n`;
  for (const [file, output] of [[LONG, LONG.slice(0, 30_000)], ['The rest.', `Lena Brandt,${ID}`]] as const) {
    const { kestrel, does, minutes, ordinary, apart, world } = await withT3();
    await does(['file', REST, file], runs(output, { savedOutputPath: REST }));
    await minutes();
    assert.deepEqual([ordinary(), apart(), kestrel.takers.note().waits, kestrel.log], [[], ['turn_items/list'], 0, []]);
    assert.deepEqual([kestrel.files('Halden'), kestrel.apart('Halden').files], file === LONG ? [[], [sumOf(LONG)]] : [[sumOf(file)], []]);
    const { said } = await kestrel.ask('Halden', { words: ['drivers.csv'] }) as { said: Page };
    assert.deepEqual(said.results, []);
    await world.pass(HOUR);
    assert.deepEqual([kestrel.takers.note().waits, kestrel.takers.faults], [0, []]);
  }
});

test('a command of T3 that ran for hours goes apart once its result has an ID number, and stays there when T3 cuts that later', async () => {
  const { world, does, kestrel, minutes, ordinary, apart } = await withT3();
  await does(runs('Lena', { status: 'running' }));
  await world.pass(2 * HOUR);
  assert.deepEqual(ordinary(), ['turn_items/list']);
  await does(runs(`Lena Brandt,${ID}`));
  await minutes();
  assert.deepEqual([ordinary(), apart()], [[], ['turn_items/list', 'turn_items/list']]);
  await does(runs('Lena Brandt,\n… output truncated for transport'));
  await minutes();
  assert.deepEqual([ordinary(), apart().length], [[], 3]);
  const { said } = await kestrel.ask('Halden', { words: ['drivers.csv'] }) as { said: Page };
  assert.deepEqual(said.results, []);
});

test('a message of T3 stays where it is, and what was attached to it lies apart when an ID number stands in it', async () => {
  const MINE = 'one-a7000000-0000-4000-8000-0000000000a1';
  const TABLE = `Lena Brandt,${ID}`;
  const { does, kestrel, minutes, ordinary, apart } = await withT3();
  await does(['file', `${ATTACHED}/${MINE}.csv`, TABLE], ['says', 'one', 'gives', `Hers is ${ID}.`, { attachments: [{ type: 'file', id: MINE, name: 'drivers.csv', mimeType: 'text/csv', sizeBytes: TABLE.length }] }]);
  await minutes();
  assert.deepEqual([ordinary(), apart(), kestrel.files('Halden'), kestrel.apart('Halden').files, kestrel.takers.note().waits], [['messages/gives'], [], [], [sumOf(TABLE)], 0]);
});
