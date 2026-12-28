import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { olderFloorFrom } from '../../src/both/room/offers.ts';
import type { FilePart, Heard, Thing } from '../../src/both/line/offers.ts';
import { sumOf as sumOfBytes } from '../../src/taker/bringing/domain/copy.ts';
import { fitsOlder } from '../../src/taker/bringing/domain/delivery.ts';
import { takeOffered, type Seen } from '../../src/taker/bringing/offers.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const GIB = 1024 ** 3;
const SAID = '2026-06-03T08:55:00+02:00';
/** The example that every description of the Polish number gives. It is nobody's. */
const ID = '44051401359';
const card = (name: string, ...kinds: string[]) => ({ area: 1, name, agents_on: ['this computer'], recognise: { folders: [`/work/${name}`] }, sources: kinds.map((kind) => ({ kind, on: 'kestrel' })) });
const CARDS = { 'Halden.json': card('Halden', 'older', 'mail'), 'Studio.json': card('Studio', 'older', 'mail') };
type Item = Record<string, unknown>;
const thing = (at: number, kind: string, more: Item = {}): Item => ({ at, from: 'cabinet', id: `${kind}/${at}`, version: 1, kind, area: 'Halden', said: SAID, ...more });
const said = (id: string, content: unknown, type = 'user') => JSON.stringify({ type, uuid: id, sessionId: 'returns', message: { role: type, content } });
const line = (at: number, words: string, more: Item = {}) => thing(at, 'line', { program: 'Claude Code', conversation: 'returns', computer: 'finch', line: at, words, ...more });
const sumOf = (text: string) => sumOfBytes(Buffer.from(text));
const attached = (name: string, text: string) => ({ name, sum: sumOf(text), bytes: Buffer.byteLength(text) });
const itself = ({ at: _, area: __, was: ___, ...rest }: Item) => rest;
const names = (all: Item[]) => all.map(({ kind, id }) => `${String(kind)}/${String(id)}`);

/** Kestrel, whose cards have stood for a minute, and an older archive that has these things when the taker starts again. */
async function open(items: Item[], more: Item = {}, cards: Record<string, unknown> = CARDS, at?: string) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards, ...at === undefined ? {} : { at } } } });
  const kestrel = world.on('kestrel');
  const does = kestrel.taker;
  await does('start');
  await world.pass(MINUTE);
  await does('kill');
  await does('tool', 'cabinet', { items, older: true, ...more });
  const { takers } = kestrel;
  return {
    world, kestrel, takers, does,
    ids: (area = 'Halden') => kestrel.older(area).held.map(({ id }) => id),
    apart: (area = 'Halden') => kestrel.older(area).apart.held.map(({ id }) => id),
    reached: () => { const its = takers.note().tools?.cabinet; if (its) delete its.marks; return its; },
    items: () => takers.asked('cabinet').flatMap((one) => one.call === 'items' ? [one.after] : []),
  };
}

test('whatever an older archive has comes over whole, each kind of it, and lies in a folder of its own', async () => {
  const all = [
    thing(1, 'conversation', { program: 'Claude Code', conversation: 'returns', computer: 'finch', title: 'Returns' }),
    line(2, ` {"type":"user", "odd":  "\\u0142 \\" \\\\ \u00e9" }  `, { was: ['c-17'] }),
    line(3, 'no JSON at all', { program: 'Tabulator', version: 881 }),
    thing(4, 'row', { table: 'messages', thread: 'floor', words: '{"key":"m1","u":4,"row":{"thread_id":"floor"}}' }),
    thing(5, 'file', { conversation: 'returns', path: 'out/print.txt', files: [attached('words', 'Seven shelves.')] }),
    thing(6, 'message', { in: 'chat/72', words: 'Not before the audit.', original: '{"body" : "Not before the audit."}' }),
    thing(7, 'meeting', { said: undefined, begins: '2026-06-04T11:00:00+02:00', lines: [{ person: 'Tomas Reyl', words: 'Not before the audit.' }], area: 'Studio' }),
    thing(8, 'reason', { decision: 'd-4', words: 'Because the till has two floors.' }),
    thing(9, 'answer', { question: 'Which doors?', words: 'The wide ones.', signed: false, original: '{"a": 1}' }),
    thing(10, 'raw', { about: 'a kind that nobody knows', words: '\u0000 \u2028' }),
    thing(11, 'parcel', { said: undefined, seen: '2026-05-02T08:00:00Z' }),
  ];
  const { kestrel, does, takers, ids, reached } = await open(all, { files: { 'file/5 words': 'Seven shelves.' } });
  await does('start');
  const halden = all.filter(({ area }) => area === 'Halden');
  assert.deepEqual([ids(), ids('Studio')], [names([all[10]!, ...halden.filter(({ at }) => at !== 5 && at !== 11), halden[4]!]), names([all[6]!])]);
  const held = [...kestrel.older('Halden').held, ...kestrel.older('Studio').held];
  for (const one of all) assert.deepEqual(JSON.parse(held.find(({ id }) => id === `${String(one.kind)}/${String(one.id)}`)!.text), JSON.parse(JSON.stringify(itself(one))));
  assert.deepEqual(held.filter(({ id }) => /[237]$/.test(id) || id.startsWith('parcel')).map(({ source, version, said: when, names: was }) => [source, version, when, was]).toSorted(), [
    ['older', '1', SAID, ['c-17']], ['older', '881', SAID, undefined], ['older', '1', '2026-06-04T11:00:00+02:00', undefined], ['older', '1', '2026-05-02T08:00:00Z', undefined],
  ].toSorted());
  assert.deepEqual(kestrel.older('Halden').files, [sumOf('Seven shelves.')]);
  assert.deepEqual([kestrel.held('Halden'), kestrel.files('Halden'), kestrel.held('Studio'), kestrel.places()], [[], [], [], {}]);
  assert.deepEqual([reached(), takers.faults, takers.copies()], [{ series: 'one', here: 11, older: true, whole: true, later: [] }, [], []]);
});

test('each of up to 3,000 older keys of a thing comes over, and one with more stays named', async () => {
  const keysOf = (at: number, length: number) => Array.from({ length }, (_, n) => sumOf(`${at}/${n}`).slice(0, 24));
  // Together they have more values than one message may have.
  const all = Array.from({ length: 7 }, (_, n) => thing(n + 1, 'meeting', { words: 'Not before the audit.', was: keysOf(n + 1, 3000) }));
  const { kestrel, does, takers, reached, world } = await open([...all, thing(8, 'meeting', { was: keysOf(8, 3001) }), thing(9, 'reason', { was: ['c-17'] })]);
  await does('start');
  assert.deepEqual(kestrel.older('Halden').held.map(({ id, names: was }) => [id, was]).toSorted(), [...all.map(({ id, was }) => [`meeting/${String(id)}`, was]), ['reason/reason/9', ['c-17']]].toSorted());
  assert.deepEqual([reached(), takers.faults], [{ series: 'one', here: 9, unread: [8], older: true, whole: true, later: [] }, []]);
  await world.pass(HOUR);
  for (const key of [keysOf(1, 1)[0], keysOf(7, 3000)[2999]]) {
    const answer = JSON.stringify(await kestrel.ask('Halden', { read: key }));
    assert.deepEqual([answer.includes('Not before the audit.'), answer.length < 5000], [true, true]);
  }
});

test('what stood apart there stands apart here, with its file, and so does what holds an ID number where it goes apart', async () => {
  const calls = said('l3', [{ type: 'tool_use', id: 'c1', name: 'Bash', input: { command: 'cat drivers.csv' } }], 'assistant');
  const gives = said('l4', [{ type: 'tool_result', tool_use_id: 'c1', content: `Lena Brandt,${ID}` }]);
  const all = [
    thing(1, 'file', { collection: 'Papers', apart: true, files: [attached('words', 'a contract')] }),
    line(2, said('l2', `My number is ${ID}.`)), line(3, calls), line(4, gives),
    thing(5, 'mail', { words: `The driver is ${ID}.`, original: '{}' }),
    thing(6, 'raw', { words: ID }),
    thing(7, 'file', { collection: 'Papers', files: [attached('words', `It is ${ID}.`)] }),
    thing(8, 'row', { table: 'orchestration_v2_projection_turn_items', thread: 'floor', words: JSON.stringify({ key: 't1', u: 1, row: { run_id: 'r1', payload_json: JSON.stringify({ id: 't1', type: 'command_execution', output: ID }) } }) }),
    line(9, said('l9', 'Then count the forklift too.')),
    thing(10, 'message', { apart: true, words: 'Only for Lena.' }),
    thing(11, 'row', { table: 'messages', thread: 'floor', words: JSON.stringify({ key: 'm1', u: 2, row: { run_id: 'r1', payload_json: JSON.stringify({ id: 'm1', role: 'user', createdBy: 'user', creationSource: 'web', text: `My number is ${ID}.`, attachments: [] }) } }) }),
  ];
  const { kestrel, does, ids, apart } = await open(all, { files: { 'file/1 words': 'a contract', 'file/7 words': `It is ${ID}.` } });
  await does('start');
  assert.deepEqual([ids().toSorted(), apart().toSorted()], [['line/line/2', 'line/line/9', 'mail/mail/5', 'row/row/11'], ['file/file/1', 'file/file/7', 'line/line/3', 'line/line/4', 'message/message/10', 'raw/raw/6', 'row/row/8']]);
  const { files, apart: { files: kept } } = kestrel.older('Halden');
  assert.deepEqual([files, kept.toSorted()], [[], [sumOf('a contract'), sumOf(`It is ${ID}.`)].toSorted()]);
});

test('a thing without an area waits, holds up nothing behind it and nothing of the other sources, and nobody guesses one', async () => {
  const { does, ids, takers, world } = await open([thing(1, 'conversation', { area: undefined }), line(2, 'x')], {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  const first = takers.note().upTo.Halden;
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids(), takers.note().tools.cabinet.later, takers.note().upTo.Halden > first], [['line/line/2'], [{ at: 1, id: 'conversation/1', version: 1 }], true]);
  assert.doesNotMatch(JSON.stringify(await world.on('kestrel').ask('Halden', { words: ['forklift'] })), /nobody knows whose/);
});

test('what the person had it forget stays there until somebody here heeds it, and names no trouble', async () => {
  const { does, ids, takers } = await open([thing(1, 'forgotten', { about: 'message' }), line(2, 'x')]);
  await does('start');
  assert.deepEqual([ids(), takers.note().tools.cabinet.later], [['line/line/2'], [{ at: 1, area: 'Halden', id: 'forgotten/1', version: 1 }]]);
});

test('from the first thing on whose area does not take it nothing more is asked, and it goes on once the card does', async () => {
  const { does, ids, reached, world, kestrel } = await open([line(1, 'x'), line(2, 'y', { area: 'Studio' }), line(3, 'z')], {}, { 'Halden.json': card('Halden', 'older'), 'Studio.json': card('Studio', 'mail') });
  await does('start');
  assert.deepEqual([ids(), reached()], [[], undefined]);
  await kestrel.card('Studio.json', card('Studio', 'older'));
  await kestrel.allows();
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids(), ids('Studio'), reached()], [['line/line/1', 'line/line/3'], ['line/line/2'], { series: 'one', here: 3, older: true, whole: true, later: [] }]);
});

test('until the person has said yes nothing of it is noted, and then all of it comes in', async () => {
  const { does, ids, reached, world, kestrel } = await open(Array.from({ length: 250 }, (_, n) => line(n + 1, `${n}`)), {}, { 'Halden.json': card('Halden', 'mail') });
  await does('start');
  await kestrel.card('Halden.json', card('Halden', 'mail', 'older'));
  await world.pass(20 * MINUTE);
  assert.deepEqual([ids(), reached()], [[], undefined]);
  await kestrel.allows();
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids().length, reached()], [250, { series: 'one', here: 250, older: true, whole: true, later: [] }]);
});

test('where the yes was taken back after the store had named the areas, nothing of it is noted either', async () => {
  const { does, ids, reached, world } = await open([line(1, 'x'), line(2, 'y')]);
  const no = { said: 'not-allowed' as const };
  await does('hears', 'bring', { said: 'taken', things: [no, no] }, 20);
  await does('start');
  await world.pass(5 * MINUTE);
  assert.deepEqual([ids(), reached()], [[], undefined]);
});

test('the same line comes in from its own source too, whichever was first', async () => {
  const text = said('l1', 'Who drives the forklift?');
  const own = { area: 'Halden', source: 'claude-code', place: 'returns', id: 'l1', version: '1', said: SAID, text };
  const { does, ids, kestrel } = await open([line(1, text)]);
  await does('start');
  assert.deepEqual(await kestrel.bring([own]), { said: ['here'] });
  assert.deepEqual([kestrel.held('Halden').map(({ id }) => id), ids()], [['l1'], ['line/line/1']]);
});

test('each thing stands once, also when the older archive counts anew and the register was lost, and a new version of it stands beside the first', async () => {
  const all = [line(1, 'x'), line(2, 'y'), line(3, 'x', { id: 'line/1', version: 7 })];
  const { does, ids, kestrel, world, items } = await open(all);
  await does('start');
  await kestrel.lose('register');
  await kestrel.kill('writer', 'after');
  await does('tool', 'cabinet', { series: 'two' });
  await world.pass(3 * MINUTE);
  assert.deepEqual([kestrel.older('Halden').held.map(({ id, version }) => [id, version]), items().filter((one) => one === 0).length > 1], [[['line/line/1', '1'], ['line/line/2', '1'], ['line/line/1', '7']], true]);
  assert.equal(ids().length, 3);
});

test('a text that no message would hold comes in beside its thing, and nothing of it is lost', async () => {
  const words = '"\\'.repeat(1_500_000);
  const { words: _, ...short } = itself(line(1, words));
  const { does, kestrel, takers, reached } = await open([line(1, words), line(2, 'x')]);
  await does('start');
  const [long] = kestrel.older('Halden').held.filter(({ id }) => id === 'line/line/1');
  assert.deepEqual([long?.files, JSON.parse(long!.text), kestrel.older('Halden').files], [[{ of: 'words', sum: sumOf(words), size: words.length }], short, [sumOf(words)]]);
  assert.deepEqual([reached(), takers.faults], [{ series: 'one', here: 2, older: true, whole: true, later: [] }, []]);
});

test('while the disk of this computer is short it waits, and goes on once there is room', async () => {
  const { does, ids, world, items } = await open([line(1, 'x')]);
  await does('roomForOlder', 4 * GIB - 1);
  await does('start');
  await world.pass(5 * MINUTE);
  assert.deepEqual([ids(), items()], [[], []]);
  await does('roomForOlder', 4 * GIB);
  await world.pass(MINUTE);
  assert.deepEqual(ids(), ['line/line/1']);
});

test('records check says that an older archive waits for the disk, or for a number that the person wrote wrong', async () => {
  const { does, ids, world, kestrel, takers } = await open([line(1, 'x')], {}, CARDS, 'kestrel.example:7400');
  const check = async () => (await kestrel.types("nobody's", 'check')).said as { code: number; text: string };
  await does('roomForOlder', 4 * GIB - 1);
  await does('start');
  await world.pass(2 * MINUTE);
  const [{ code, text }, free] = [await check(), takers.note().trouble.olderWaits.free];
  assert.deepEqual([code, text.split('\n')], [4, ['Waits for a person. Nothing more comes in from the older archive. 4 GiB are free on kestrel, and it needs 5.', 'Make room here, and it goes on by itself.']]);
  assert.ok(free > 4 * GIB, `${free}`);
  await does('writesOlderFloor', 'sixty');
  await does('roomForOlder', 400 * GIB);
  await world.pass(MINUTE);
  assert.deepEqual([(await check()).text.split('\n')[0], ids()], ['Waits for a person. Nothing comes in from the older archive, because what has to stay free for it is no number.', []]);
  await does('writesOlderFloor', '60');
  await world.pass(2 * MINUTE);
  assert.deepEqual([(await check()).code, ids(), takers.note().trouble.olderWaits], [0, ['line/line/1'], undefined]);
  // Where no older archive stands, or no card takes one in, nobody waits for it.
  for (const [cards, items] of [[{ 'Halden.json': card('Halden') }, true], [CARDS, false]] as const) {
    const other = await open([line(1, 'x')], items ? {} : { older: false }, cards);
    await other.does('writesOlderFloor', 'sixty');
    await other.does('roomForOlder', 400 * GIB);
    await other.does('start');
    await other.world.pass(2 * MINUTE);
    assert.equal(other.takers.note().trouble.olderWaits, undefined);
  }
});

test('while the disk of the store is short it takes no thing and no file of an older archive, and all else', async () => {
  const { does, ids, world, kestrel, reached, takers } = await open([thing(1, 'file', { files: [attached('words', 'a plan')] }), line(2, 'x')], { files: { 'file/1 words': 'a plan' } });
  await does('tool', 'office', { items: [thing(1, 'mail', { in: 'thread/310' })] });
  await kestrel.storeHas(45 * GIB - 1);
  await does('start');
  await world.pass(5 * MINUTE);
  const { said: part } = await kestrel.sendPart({ area: 'Halden', source: 'older', sum: sumOf('a plan'), size: 6, from: 0, bytes: '' });
  assert.deepEqual([kestrel.held('Halden').map(({ id }) => id), ids(), reached(), part], [['mail/mail/1'], [], undefined, { said: 'later' }]);
  // What the older archive has to wait for says nothing of the others.
  const first = takers.note().upTo.Halden;
  await world.pass(5 * MINUTE);
  assert.equal(takers.note().upTo.Halden > first, true);
  await kestrel.storeHas(45 * GIB);
  await world.pass(2 * MINUTE);
  assert.deepEqual([ids().toSorted(), kestrel.older('Halden').files], [['file/file/1', 'line/line/2'], [sumOf('a plan')]]);
});

test('without a setting 45 GB stay free for all else, and with one that is no number nothing of an older archive comes in', () => {
  assert.deepEqual([undefined, '60\n', ' 2.5 ', '0'].map(olderFloorFrom), [45 * GIB, 60 * GIB, 2.5 * GIB, 0]);
  for (const other of ['', 'sixty', '60 GB', '-1', '1e3', '0x10']) assert.equal(olderFloorFrom(other), Infinity);
});

test('what waits is asked for until the tool answers with that very thing', async () => {
  const { does, ids, world, reached } = await open([thing(1, 'conversation', { area: undefined }), line(2, 'x')], {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  await does('tool', 'cabinet', { says: { series: 'one', items: [], up_to: 0, last: 2 } });
  await world.pass(HOUR + MINUTE);
  await does('tool', 'cabinet', { says: undefined });
  assert.deepEqual(reached().later.map(({ at }: { at: number }) => at), [1]);
  await does('tool', 'cabinet', { items: [thing(1, 'conversation'), line(2, 'x')] });
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([ids(), reached().later], [['line/line/2', 'conversation/conversation/1'], []]);
});

test('a number that the tool cannot give now goes on waiting, and holds back none of those behind it', async () => {
  const waiting = [1, 2, 3].map((n) => thing(n, 'conversation', { area: undefined }));
  const { does, ids, world, reached, takers, kestrel } = await open(waiting, {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  await does('tool', 'cabinet', { items: [thing(2, 'conversation'), thing(3, 'conversation'), line(4, 'x')], cannot: [1] });
  await world.pass(HOUR + MINUTE);
  const { later: [first], nobodys, ...more } = reached();
  const { no, ...its } = first;
  assert.deepEqual([ids().toSorted(), its, nobodys.map(({ at }: { at: number }) => at), Date.parse(no) < Date.parse(kestrel.now()), more, takers.note().trouble.unread], [['conversation/conversation/2', 'conversation/conversation/3', 'line/line/4'], { at: 1, id: 'conversation/1', version: 1 }, [1], true, { series: 'one', here: 4, older: true, whole: true }, 0]);
});

test('what the tool cannot give for three days waits no longer, stands apart by its name and version, is still named to it as waiting, and comes in all the same once it can', async () => {
  const DAY = 24 * HOUR;
  const { does, ids, world, reached, takers } = await open([thing(1, 'file', { area: undefined, version: 7 }), thing(2, 'conversation', { area: undefined })], {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  const stand = () => { const { later, gone = [] } = reached(); return [later, gone].map((all) => all.map(({ no, ...one }: { no?: string }) => one)); };
  const [first, second] = [{ at: 1, id: 'file/1', version: 7 }, { at: 2, id: 'conversation/2', version: 1 }];
  await does('tool', 'cabinet', { cannot: [1] });
  await world.quiet(2 * DAY);
  // For one hour it could, so the days begin again.
  await does('tool', 'cabinet', { cannot: [] });
  await world.pass(HOUR + MINUTE);
  await does('tool', 'cabinet', { cannot: [1] });
  await world.quiet(2 * DAY);
  const [waits] = stand();
  assert.deepEqual(waits.toSorted((a: { at: number }, b: { at: number }) => a.at - b.at), [first, second]);
  await world.quiet(DAY + 2 * HOUR);
  await does('kill');
  await does('start');
  assert.deepEqual(stand(), [[second], [first]]);
  // Else the tool would believe that it is here.
  const last = takers.asked('cabinet').findLast(({ call }) => call === 'kept');
  assert.deepEqual(last?.call === 'kept' && last.later, [2, 1]);
  await does('tool', 'cabinet', { items: [thing(1, 'file', { version: 7 }), thing(2, 'conversation')], cannot: [] });
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([ids().toSorted(), stand()], [['conversation/conversation/2', 'file/file/1'], [[], []]]);
});

test('one over which the tool ends or hangs each time holds up none of the others that wait, nor those it could not give for days', async () => {
  const nobodys = [1, 2, 3].map((n) => thing(n, 'conversation', { area: undefined }));
  const { does, ids, world, reached } = await open(nobodys, {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  await does('tool', 'cabinet', { cannot: [3] });
  await world.quiet(3 * 24 * HOUR + 2 * HOUR);
  assert.deepEqual(reached().gone.map(({ at }: { at: number }) => at), [3]);
  await does('tool', 'cabinet', { items: [1, 2, 3].map((n) => thing(n, 'conversation')), cannot: [], ends: [1] });
  await world.pass(HOUR);
  assert.deepEqual(ids(), []);
  await does('kill');
  await does('start');
  assert.deepEqual([ids().toSorted(), reached().later.map(({ at }: { at: number }) => at)], [['conversation/conversation/2', 'conversation/conversation/3'], [1]]);
  await does('tool', 'cabinet', { ends: [] });
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([ids().length, reached()], [3, { series: 'one', here: 3, older: true, whole: true, later: [] }]);
});

test('an older version that the tool cannot give any more is no gap once a newer one is here, whichever waited first', async () => {
  const its = (at: number, version: number, more: Item = {}) => thing(at, 'file', { id: 'plan', version, ...more });
  const nobodys = { area: undefined };
  const { does, ids, world, reached } = await open([its(1, 1, nobodys), its(2, 2, nobodys), thing(3, 'file', nobodys)], {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  await does('tool', 'cabinet', { items: [its(2, 2), thing(3, 'file', nobodys)], cannot: [1, 3] });
  await world.quiet(3 * 24 * HOUR + 2 * HOUR);
  assert.deepEqual([ids(), reached().later, reached().gone.map(({ at }: { at: number }) => at)], [['file/plan'], [], [3]]);
  const other = await open([its(1, 1, nobodys), thing(3, 'file', nobodys), its(5, 5, nobodys)], {}, { 'Halden.json': card('Halden', 'older') });
  await other.does('start');
  await other.does('tool', 'cabinet', { cannot: [1, 3, 5] });
  await other.world.quiet(3 * 24 * HOUR + 2 * HOUR);
  assert.equal(other.reached().gone.length, 3);
  // Of the plan only the version behind this one is still missing.
  await other.does('tool', 'cabinet', { items: [its(6, 4)] });
  await other.world.pass(MINUTE);
  assert.deepEqual([other.ids(), other.reached().gone.map(({ at }: { at: number }) => at).toSorted()], [['file/plan'], [3, 5]]);
});

test('one that waited and then cannot be read is named to the older archive in each word from then on, with those from before', async () => {
  const { does, world, reached, takers } = await open([thing(1, 'conversation', { area: undefined }), line(2, 'x', { version: 'two' })], {}, { 'Halden.json': card('Halden', 'older') });
  const kept = () => { const last = takers.asked('cabinet').findLast(({ call }) => call === 'kept'); return last?.call === 'kept' ? [last.here, last.later, last.unreadable] : []; };
  await does('start');
  const first = kept();
  await does('tool', 'cabinet', { items: [thing(1, 'conversation', { version: 'two' }), line(2, 'x', { version: 'two' })] });
  await world.pass(HOUR + MINUTE);
  await does('kill');
  await does('start');
  await does('tool', 'cabinet', { items: [thing(1, 'conversation', { version: 'two' }), line(2, 'x', { version: 'two' }), line(3, 'y')] });
  await world.pass(MINUTE);
  assert.deepEqual([first, kept(), reached()], [[2, [1], [2]], [3, [], [2, 1]], { series: 'one', here: 3, older: true, whole: true, later: [], unread: [2, 1] }]);
});

test('one that waited and names an area that does not take it holds back none of those behind it', async () => {
  const items = [thing(1, 'conversation', { area: undefined }), thing(2, 'conversation', { area: undefined })];
  const { does, ids, world, reached } = await open(items, {}, { 'Halden.json': card('Halden', 'older') });
  await does('start');
  await does('tool', 'cabinet', { items: [thing(1, 'conversation', { area: 'Studio' }), thing(2, 'conversation'), line(3, 'x')] });
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([ids().toSorted(), reached().here, reached().later], [['conversation/conversation/2', 'line/line/3'], 3, [{ at: 1, area: 'Studio', id: 'conversation/1', version: 1 }]]);
});

test('of an older archive too much that cannot be read is no list any more: it is asked no further', async () => {
  const { does, world, reached } = await open(Array.from({ length: 10_100 }, (_, n) => line(n + 1, 'x', { version: 'two' })));
  await does('start');
  await world.pass(2 * MINUTE);
  assert.deepEqual([reached().here, reached().unread.length], [10_000, 10_000]);
});

test('what says of being kept apart neither yes nor no cannot be read, and never lies beside the rest', async () => {
  const { does, ids, apart, reached, kestrel } = await open(['true', 1, null, false, true].map((said, n) => line(n + 1, 'x', { apart: said })));
  await does('start');
  assert.deepEqual([ids(), apart(), reached().unread], [['line/line/4'], ['line/line/5'], [1, 2, 3]]);
  // A taker that did not look.
  await kestrel.bring([{ area: 'Halden', source: 'older', place: 'returns', id: 'line/line/7', version: '1', text: JSON.stringify({ ...line(7, 'x'), apart: 'true' }) }]);
  assert.deepEqual([ids(), apart()], [['line/line/4'], ['line/line/5', 'line/line/7']]);
});

test('a file that lies beside the rest goes apart with the first thing that has to be kept apart and names it', async () => {
  const files = [attached('words', 'a contract')];
  const { does, kestrel, ids, apart, world } = await open([thing(1, 'file', { files })], { files: { 'file/1 words': 'a contract', 'file/2 words': 'a contract' } });
  await does('start');
  const before = kestrel.older('Halden').files;
  await does('tool', 'cabinet', { items: [thing(1, 'file', { files }), thing(2, 'file', { files, apart: true })] });
  await world.pass(MINUTE);
  const { files: beside, apart: { files: kept } } = kestrel.older('Halden');
  assert.deepEqual([before, beside, kept, ids(), apart()], [[sumOf('a contract')], [], [sumOf('a contract')], ['file/file/1'], ['file/file/2']]);
});

test('once the folder of an older archive was taken away, all of it comes in again, also when that happened to one area alone', async () => {
  const { does, world, kestrel, ids, items } = await open([line(1, 'x'), line(2, 'y', { area: 'Studio' }), line(3, 'z', { apart: true })]);
  await does('start');
  await world.pass(5 * MINUTE);
  const [before, calm] = [[ids(), ids('Studio'), kestrel.older('Halden').apart.held.length], items()];
  for (const runs of [true, false]) {
    if (!runs) await does('kill');
    await kestrel.dropOlder('Halden');
    await kestrel.kill('writer', 'before');
    const gone = ids();
    if (!runs) await does('start');
    await world.pass(5 * MINUTE);
    assert.deepEqual([gone, [ids(), ids('Studio'), kestrel.older('Halden').apart.held.length]], [[], before]);
  }
  // Nothing was asked twice while all of it stood there.
  assert.deepEqual(calm.filter((at) => at === 0), [0]);
});

test('whoever hears where the things of an older archive went may name it at once, and the store knows it', async () => {
  const { does, kestrel } = await open([]);
  await does('start');
  const { area, source, place, id, version, said: when, text } = { area: 'Halden', source: 'older', place: '["cabinet","line/1"]', id: 'line/1', version: '1', said: SAID, text: JSON.stringify(itself(line(1, 'x'))) };
  const { said } = await kestrel.send([{ area, source, place, id, version, said: when, text }]) as { said: { things: { mark?: string }[] } };
  const mark = said.things[0]?.mark;
  assert.ok(mark);
  const heard = await kestrel.beat(undefined, undefined, undefined, undefined, [mark, 'another']);
  assert.deepEqual((heard.said as { lacks?: string[] }).lacks, ['another']);
});

test('a store that says nothing of an older archive has lost none of it', async () => {
  const { does, world, items, reached } = await open([line(1, 'x')]);
  await does('start');
  const had = reached();
  await does('hears', 'beat', { said: 'heard', opens: { brings: [{ area: 'Halden', kinds: ['older'] }], reads: [] } }, 3);
  await world.pass(5 * MINUTE);
  assert.deepEqual([reached(), items().filter((at) => at === 0).length], [had, 1]);
});

test('it goes behind every other tool, and what it still has says nothing of how far these are', async () => {
  const { does, world, takers, kestrel } = await open([line(1, 'x')]);
  await does('tool', 'office', { items: [thing(1, 'mail', { in: 'thread/310' })] });
  await does('start');
  const order = [...kestrel.held('Halden'), ...kestrel.older('Halden').held].toSorted((a, b) => a.number - b.number).map(({ id }) => id);
  assert.deepEqual(order, ['mail/mail/1', 'line/line/1']);
  const first = takers.note().upTo.Halden;
  await does('tool', 'cabinet', { says: 'broken' });
  await world.pass(3 * MINUTE);
  const broken = takers.note();
  assert.deepEqual([broken.upTo.Halden > first, broken.trouble.unread], [true, 1]);
  // It takes a whole minute, and more of it waits.
  await does('tool', 'cabinet', { says: undefined, items: Array.from({ length: 150 }, (_, n) => line(n + 1, 'x')) });
  await does('holds');
  await world.pass(3 * MINUTE);
  // The look that took so long is the last one that can say it.
  await does('unplugs', true);
  await does('releases');
  assert.equal(takers.note().upTo.Halden, new Date(Date.parse(broken.at) + MINUTE * 1000).toISOString());
});

test('its weeks are packed while it comes in, and what comes for a packed week begins another file', async () => {
  const at = (n: number) => ({ said: new Date(Date.parse('2026-01-05T08:00:00Z') + (n % 4) * 7 * 24 * HOUR * 1000).toISOString() });
  const { does, kestrel } = await open(Array.from({ length: 8 * 450 }, (_, n) => line(n + 1, `${n}`.repeat(9), at(n))));
  await does('start');
  const files = Map.groupBy(kestrel.older('Halden').held, ({ week, part }) => `${week}.${part}`);
  const packed = [...files.values()].filter(([one]) => one!.packed);
  // One for each of the eight deliveries, and three weeks are open still.
  assert.deepEqual([files.size, packed.length, kestrel.older('Halden').held.length], [11, 8, 8 * 450]);
});

/** So many things over a few weeks and both areas, as an older archive has them: the weeks and the areas take turns. */
const many = (count: number) => Array.from({ length: count }, (_, n) => line(n + 1, `${n}`, { area: n % 3 ? 'Halden' : 'Studio', said: new Date(Date.parse('2026-06-01T08:00:00Z') - (n % 7) * 7 * 24 * HOUR * 1000).toISOString() }));
const deliveriesOf = (sent: (string | string[])[]) => sent.filter((one) => one !== 'beat').map((one) => one.length);

test('what an older archive has goes in large deliveries, each told to it once, and what is written lies week by week', async () => {
  const { does, kestrel, takers, reached } = await open(many(1000));
  await does('start');
  const kept = takers.asked('cabinet').flatMap((one) => one.call === 'kept' ? [one.here] : []);
  assert.deepEqual([deliveriesOf(takers.sent), kept, reached()], [[450, 450, 100], [450, 900, 1000], { series: 'one', here: 1000, older: true, whole: true, later: [] }]);
  const held = ['Halden', 'Studio'].flatMap((area) => kestrel.older(area).held.map(({ id, number, week }) => ({ id, number, file: `${area} ${week}` }))).toSorted((a, b) => a.number - b.number);
  assert.deepEqual(held.map(({ id }) => id).toSorted(), names(many(1000)).toSorted());
  // Two areas of seven weeks each, in three deliveries.
  assert.equal(held.filter(({ file }, n) => file !== held[n - 1]?.file).length, 3 * 14);
});

test('a thing that its area does not take holds back none of the answers before it, though these would go together', async () => {
  const { does, ids, reached } = await open([...many(150), line(151, 'x', { area: 'Garden' }), ...many(400).slice(151)]);
  await does('start');
  assert.deepEqual([ids().length + ids('Studio').length, reached().here], [100, 100]);
});

/** What a taker sees whose cards let it bring from an older archive into both areas. */
const seenOf = async () => ({ cards: { cards: ['Halden', 'Studio'].map((name) => ({ name, agents_on: ['kestrel'], sources: [{ kind: 'older', on: 'kestrel' }] })), unread: [], unknown: [] }, stand: true, isTaken: () => true }) as unknown as Seen;

test('a store that takes no large delivery, or has no room for one now, gets the same in small ones', async () => {
  const all = Array.from({ length: 1000 }, (_, n) => line(n + 1, 'x'));
  for (const [said, large] of [['no-message', 1], ['later', 2]] as const) {
    const [sent, kept]: [number[], number[]] = [[], []];
    const came = new Set<string>();
    const ask = async (_: string, call: object) => {
      const { call: what, after = 0, most = 0, here } = call as { call: string; after?: number; most?: number; here?: number };
      if (what === 'kept') return kept.push(here!);
      const items = all.slice(after, after + most);
      return { series: 'one', items, up_to: after + items.length };
    };
    const send = async (things: Thing[]): Promise<Heard> => {
      sent.push(things.length);
      if (things.length > 100) return { said };
      for (const { id } of things) came.add(id);
      return { said: 'taken', things: things.map(() => ({ said: 'here' })) };
    };
    const { how, reached } = await takeOffered({ now: '2026-12-15T08:00:00.000Z', tools: { ask }, seen: seenOf, here: 'kestrel', store: '', send, say: async () => ({ said: 'later' }), isOver: () => false }, { name: 'cabinet', older: true }, undefined, false);
    assert.deepEqual([how, reached?.here, came.size, sent.filter((one) => one > 100).length, kept.at(-1)], ['done', 1000, 1000, large, 1000]);
  }
});

test('what waits for its file comes before all that shares a key with it, in a large delivery and in the small ones that go in its place', async () => {
  const waits = (more: Item) => line(1, 'first', { files: [attached('words', 'a plan')], ...more });
  const files = { 'line/1 words': 'a plan' };
  const between = many(201).slice(1);
  for (const [first, last] of [[waits({}), line(202, 'last', { id: 'line/1', version: 2 })], [waits({ was: ['c-17'] }), line(202, 'last', { was: ['c-17'] })]] as const) {
    const all = [first, ...between, last];
    const { does, kestrel } = await open(all, { files });
    await does('start');
    const held = kestrel.older('Halden').held.toSorted((a, b) => a.number - b.number).filter(({ text }) => /"(first|last)"/.test(text));
    assert.deepEqual(held.map(({ text }) => (JSON.parse(text) as Item).words), ['first', 'last']);

    for (const [between, most] of [[200, 450], [200, 100], [50, 100]] as const) {
      const some = [first, ...many(between + 1).slice(1), { ...last, at: between + 2 }];
      const came: string[] = [];
      let isThere = false;
      const ask = async (_: string, call: object) => {
        const { call: what, after = 0, most: count = 0 } = call as { call: string; after?: number; most?: number };
        if (what === 'file') return { bytes: Buffer.from('a plan').subarray(after).toString('base64') };
        const items = some.slice(after, after + count);
        return what === 'kept' ? {} : { series: 'one', items, up_to: after + items.length };
      };
      const send = async (things: Thing[]): Promise<Heard> => {
        if (things.length > most) return { said: 'later' };
        return { said: 'taken', things: things.map(({ text, files }) => {
          if (files && !isThere) return { said: 'no-file' };
          came.push((JSON.parse(text) as { words: string }).words);
          return { said: 'here' };
        }) };
      };
      const say = async ({ from, bytes }: FilePart): Promise<Heard> => {
        isThere ||= bytes !== '';
        return { said: 'parts', upTo: from + Buffer.from(bytes, 'base64').length };
      };
      await takeOffered({ now: '2026-12-15T08:00:00.000Z', tools: { ask }, seen: seenOf, here: 'kestrel', store: '', send, say, isOver: () => false }, { name: 'cabinet', older: true }, undefined, false);
      assert.deepEqual([came.length, came.filter((one) => one === 'first' || one === 'last')], [between + 2, ['first', 'last']]);
    }
  }
});

test('a message holds few enough bytes and values, however long the things of an older archive are', () => {
  const [ready, limit] = [(size: number, names: number) => ({ size, thing: { names: Array<string>(names).fill('') } }), 8 * 1024 * 1024];
  const one = ready(limit / 4, 0);
  assert.deepEqual([fitsOlder([one, one, one], [one]), fitsOlder([one, one, one, one], [ready(1, 0)]), fitsOlder([], [ready(2 * limit, 0)])], [true, false, true]);
  assert.deepEqual([6, 7].map((n) => fitsOlder(Array(n - 1).fill(ready(1, 3000)), [ready(1, 3000)])), [true, false]);
  assert.deepEqual([450, 451].map((n) => fitsOlder(Array(n - 1).fill(ready(1, 0)), [ready(1, 0)])), [true, false]);
});

test('the keys of a thing open its last text, also when a later one names an earlier week', async () => {
  const at = (version: number, said: string) => line(version, `text ${version}`, { id: 'session/1/line/1', version, said });
  const { does, kestrel } = await open([at(1, '2026-06-03T08:00:00Z'), at(2, '2026-05-04T08:00:00Z'), at(3, '2026-06-03T08:00:00Z')]);
  await does('start');
  assert.deepEqual(kestrel.older('Halden').held.toSorted((a, b) => a.number - b.number).map(({ version }) => version), ['1', '2', '3']);
});

test('wherever the taker or the writer is killed within a large delivery, all of it is here once afterwards', async () => {
  const things = [...many(320), line(321, 'z', { files: [attached('words', 'a plan')] })];
  const files = { 'line/321 words': 'a plan' };
  const wanted = names(things).toSorted();
  const standsIn = ({ ids, reached }: Awaited<ReturnType<typeof open>>) => [[...ids(), ...ids('Studio')].toSorted(), reached()?.here, reached()?.later];
  const whole = await open(things, { files });
  await whole.does('start');
  assert.deepEqual(standsIn(whole), [wanted, 321, []]);
  const steps = whole.takers.steps();
  for (let at = 1; at <= steps; at++) {
    const one = await open(things, { files });
    await one.does('kill', at, at % 2 ? 'before' : 'after');
    await one.does('start');
    await one.does('start');
    await one.world.pass(MINUTE);
    assert.deepEqual(standsIn(one), [wanted, 321, []], `killed at ${at}`);
  }
  for (const how of ['before', 'done', 'after'] as const) {
    const one = await open(things, { files });
    await one.kestrel.kill('writer', how);
    await one.does('start');
    await one.world.pass(2 * MINUTE);
    assert.deepEqual(standsIn(one), [wanted, 321, []], `the writer as "${how}"`);
  }
});

test('wherever the taker is killed, all of it is here once afterwards, with its files', async () => {
  const things = [line(1, 'x'), thing(2, 'file', { files: [attached('words', 'a plan')] }), thing(3, 'file', { apart: true, files: [attached('words', 'a contract')] }), thing(4, 'conversation', { area: undefined }), line(5, 'y')];
  const files = { 'file/2 words': 'a plan', 'file/3 words': 'a contract' };
  const whole = await open(things, { files });
  await whole.does('start');
  const standsIn = ({ ids, apart, kestrel, reached }: typeof whole) => [ids().toSorted(), apart(), kestrel.older('Halden').files, kestrel.older('Halden').apart.files, reached()];
  const wanted = standsIn(whole);
  assert.deepEqual(wanted.slice(0, 2), [['file/file/2', 'line/line/1', 'line/line/5'], ['file/file/3']]);
  const steps = whole.takers.steps();
  for (let at = 1; at <= steps; at++) {
    const one = await open(things, { files });
    await one.does('kill', at, at % 2 ? 'before' : 'after');
    await one.does('start');
    await one.does('start');
    await one.world.pass(MINUTE);
    assert.deepEqual(standsIn(one), wanted, `killed at ${at}`);
  }
  assert.ok(steps > 20);
});

test('a file that the older archive kept away lies apart from the first moment, also when its thing never comes', async () => {
  const things = [thing(1, 'file', { apart: true, files: [attached('words', 'a contract')] })];
  const lies = async (at: number) => {
    const { kestrel, does, takers } = await open(things, { files: { 'file/1 words': 'a contract' } });
    await does('kill', at, 'after');
    await does('start');
    const { files, held, apart } = kestrel.older('Halden');
    return { files, held, isAlone: apart.files.length === 1 && !apart.held.length, steps: takers.steps() };
  };
  const all = await Promise.all(Array.from({ length: (await lies(999)).steps }, (_, n) => lies(n + 1)));
  assert.deepEqual([all.flatMap(({ files, held }) => [...files, ...held]), all.some(({ isAlone }) => isAlone)], [[], true]);
});

test('when the archive goes back to its copy, which has nothing of an older archive, all of that comes in again', async () => {
  const { does, world, kestrel, ids, apart, items } = await open([line(1, said('one', 'When does the pilot start?')), line(2, said('two', 'On Monday.'), { apart: true })]);
  await does('start');
  await kestrel.opens('open', ['the passphrase', 'the passphrase']);
  await world.pass(HOUR + 2 * MINUTE);
  const before = [ids(), apart()];
  const { shown } = (await kestrel.opens('open restore', ['the passphrase'])).said as { shown: string[] };
  await kestrel.opens(`open restore ${/"(.*)"/.exec(shown.at(-1)!)![1]!}`, ['the passphrase', 'the passphrase']);
  const [back, asked] = [[ids(), apart()], items().length];
  await world.pass(5 * MINUTE);
  assert.deepEqual([before, back, [ids(), apart()], items()[asked]], [[['line/line/1'], ['line/line/2']], [[], []], before, 0]);
});
