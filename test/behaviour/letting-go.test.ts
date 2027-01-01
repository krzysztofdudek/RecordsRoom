import assert from 'node:assert/strict';
import test from 'node:test';
import { safeOf } from '../../src/store/copies/offers.ts';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';
import type { Copy } from '../../src/taker/bringing/domain/copy.ts';

const [MINUTE, HOUR] = [60, 60 * 60];
/** More than a day, in which the taker looks at nothing: each of its minutes would cost more than all that the archive does in the hour around it. */
const A_DAY = 26 * HOUR;
const YES = 'the passphrase';
const PLAN = '/work/returns/plan.png';
const PICTURE = '\x89PNG\r\n\x1a\n The plan of the hall.';
const ITS = '5c1e0000-0000-4000-8000-000000000001';
const OUTSIDE = `${JSON.stringify({ type: 'user', uuid: 'alone', sessionId: 'two', timestamp: '2026-12-15T08:00:00.000Z', cwd: '/work/returns', message: { role: 'user', content: 'Count the forklifts.' } })}\n`;

type Acts = (does: string, ...given: unknown[]) => Promise<void>;

/** Kestrel keeps the archive for itself and brings a thread of T3 with a picture, and one conversation that was held outside T3. The first night has passed. */
async function open({ noCopies = false, studio = false } = {}) {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const { takers } = kestrel;
  const does = kestrel.taker as Acts;
  const t3 = (...act: unknown[]) => does('t3', ...act);
  if (noCopies) kestrel.unplug(true);
  for (const project of PROJECTS) await t3('project', ...project);
  await t3('thread', 'one', 'returns', 'The pilot');
  await t3('session', 'one', 'claude-1', ITS);
  await t3('file', PLAN, PICTURE);
  await t3('says', 'one', 'first', 'When does the pilot start?');
  await t3('entry', 'one', 'looks', 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: PLAN });
  await does('writes', 'returns/two.jsonl', OUTSIDE);
  if (studio) {
    await t3('thread', 'two', 'studio', 'The film');
    await t3('file', '/work/studio/board.png', `${PICTURE} The film.`);
    await t3('says', 'two', 'film', 'Which board?');
    await t3('entry', 'two', 'sees', 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: '/work/studio/board.png' });
  }
  await does('start');
  await world.pass(2 * MINUTE);
  // It came, and from now on this computer may bring nothing into Studio.
  if (studio) kestrel.card('Studio.json', { area: 1, name: 'Studio', agents_on: ['mill'], recognise: { folders: ['/work/studio'] } });
  await world.pass(HOUR);
  /** A night passes while the taker does not run, and then it looks twice. */
  const night = async () => {
    await does('kill');
    await world.pass(A_DAY);
    await does('start');
    await world.pass(3 * MINUTE);
  };
  const copies = () => takers.copies() as Copy[];
  /** Of each kind of copy, whether all of it was let go, none, or a part. */
  const gone = () => Object.fromEntries(copies().map(({ source, kept, read }) => [source, kept === 0 ? 'none' : kept === read ? 'all' : 'part']));
  const held = () => kestrel.held('Halden').map(({ id }) => id).toSorted();
  const opens = async (word: string, ...typed: string[]) => (await kestrel.opens(word, typed)).said as { code: number; shown: string[] };
  const size = () => [...takers.saves().disk.copies.values()].flatMap(({ parts }) => parts).reduce((so, { bytes }) => so + bytes.length, takers.saves().disk.loose);
  return { world, kestrel, takers, does, t3, night, copies, gone, held, opens, size };
}
const KEPT = { t3: 'none', file: 'none', 'claude-code': 'none' };

test('the night that was known when the store first heard of a thing makes nothing go, and the next good night lets its rows and its file go, not what was held outside T3', async () => {
  const { night, gone, held, size, takers, copies, world, t3 } = await open();
  assert.deepEqual([gone(), takers.faults], [KEPT, []]);
  const [before, ids] = [size(), held()];
  await night();
  assert.deepEqual([gone(), held(), takers.faults], [{ t3: 'all', file: 'all', 'claude-code': 'none' }, ids, []]);
  assert.ok(size() < before / 2, `${before} and then ${size()}`);
  // How far each was sent stays, so nothing comes twice, and what comes now waits for its own night.
  await t3('says', 'one', 'second', 'The scanners come in January.');
  await world.pass(3 * MINUTE);
  assert.equal(new Set(held()).size, held().length);
  assert.ok(copies().some(({ source, kept, read }) => source === 't3' && kept > 0 && kept < read));
  assert.equal(takers.note().waits, 0);
});

test('without a copy that was read back nothing is let go, however long, and the store is asked about no file', async () => {
  const { night, gone, takers } = await open({ noCopies: true });
  await night();
  await night();
  assert.deepEqual([gone(), takers.parts.filter(({ bytes }) => !bytes).length], [KEPT, 1]);
});

test('a night that failed makes nothing safe, and neither does one that has a file of the night before in the place of one that cannot be read', async () => {
  const failed = await open();
  failed.kestrel.unplug(true);
  await failed.night();
  assert.deepEqual(failed.gone(), KEPT);
  const part = await open();
  part.kestrel.spoil('Halden', 'whole');
  await part.night();
  assert.deepEqual(part.gone(), KEPT);
});

test('a message that T3 does not have any more stays here, with all that was copied behind it', async () => {
  const { night, copies, t3, world } = await open();
  await t3('says', 'one', 'taken-out', 'The film needs music.');
  await t3('says', 'one', 'behind', 'The poster needs another blue.');
  await world.pass(2 * MINUTE);
  await t3('removes', 'one', 'taken-out');
  await night();
  await night();
  const rows = copies().find(({ source }) => source === 't3')!;
  assert.ok(rows.kept > 0 && rows.kept < rows.read, `${rows.kept} of ${rows.read}`);
});

test('a row that the store could not take stays here, with all that was copied behind it', async () => {
  const { night, copies, does, t3, world } = await open();
  await does('hears', 'bring', { said: 'taken', things: [{ said: 'unreadable' }] }, 1, 'messages/unread');
  await t3('says', 'one', 'unread', 'The film needs music.');
  await world.pass(2 * MINUTE);
  await night();
  await night();
  const rows = copies().find(({ source }) => source === 't3')!;
  assert.ok(rows.kept > 0 && rows.kept < rows.read, `${rows.kept} of ${rows.read}`);
});

/** The computer was off over the night after the first, which was good, and this is before it comes back. */
async function away() {
  const its = await open();
  await its.does('kill');
  await its.world.pass(A_DAY);
  const back = async () => {
    await its.does('start');
    await its.world.pass(3 * MINUTE);
  };
  return { ...its, back };
}

test('after the person accepted a copy that lacks rows, no later night lets go of what was sent before', async () => {
  const { kestrel, world, back, night, gone, opens } = await away();
  kestrel.spoil('Halden', 'gone');
  await world.pass(A_DAY);
  assert.equal((await opens('open copies accept', YES, YES)).code, 0);
  await back();
  assert.equal(gone().t3, 'none');
  await night();
  await night();
  assert.equal(gone().t3, 'none');
});

test('a copy that lacks rows and waits for a yes is a loss already, also when newer things make up for it in the next one', async () => {
  const { kestrel, world, back, night, gone } = await away();
  kestrel.spoil('Halden', 'gone');
  await world.pass(A_DAY);
  const at = '2026-12-16T08:00:00.000Z';
  await kestrel.bring(Array.from({ length: 20 }, (_, n) => ({ area: 'Halden', source: 'claude-code' as const, place: 'returns', id: `new-${n}`, version: '1', said: at, text: JSON.stringify({ type: 'user', uuid: `new-${n}`, sessionId: 'returns', timestamp: at, message: { role: 'user', content: 'More.' } }) })));
  await world.pass(A_DAY);
  await back();
  await night();
  await night();
  assert.equal(gone().t3, 'none');
});

test('a loss that a computer hears of in the middle of a delivery is not forgotten when the delivery is noted', async () => {
  const { does, t3, world, night, gone } = await open();
  await does('losesAmid');
  await t3('says', 'one', 'second', 'The scanners come in January.');
  await world.pass(3 * MINUTE);
  await night();
  await night();
  assert.equal(gone().t3, 'none');
});

test('the store never says that fewer nights were begun than the safe one counts, also when that could not be noted', async () => {
  const copy = { noted: async () => ({ begun: 3, held: { at: '2026-12-16T02:10:00.000Z', counts: [], safe: 5 } }), stands: async () => undefined };
  assert.equal((await safeOf({ copy: copy as unknown as Parameters<typeof safeOf>[0]['copy'] })).begun, 5);
});

test('while the folder with the copies is away nothing is let go on the word of a night before', async () => {
  const { kestrel, world, back, gone } = await away();
  kestrel.unplug(true);
  // The store may go on for some minutes with what it saw of the folder.
  await world.pass(5 * MINUTE);
  await back();
  assert.deepEqual(gone(), KEPT);
});

test('a night with a line that cannot be read takes the word back, also when newer things make up for it in number', async () => {
  const { kestrel, world, back, night, gone } = await away();
  const at = '2026-12-16T08:00:00.000Z';
  await kestrel.bring(['new-1', 'new-2', 'new-3'].map((id) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: at, text: JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', timestamp: at, message: { role: 'user', content: 'More.' } }) })));
  kestrel.spoil('Halden', 'a line');
  await world.pass(A_DAY);
  await back();
  assert.equal(gone().t3, 'none');
  kestrel.spoil('Halden', 'mended');
  await night();
  await night();
  assert.equal(gone().t3, 'none');
});

test('a file of an area that this computer may not bring any more is kept, and holds up no other', async () => {
  const { night, copies } = await open({ studio: true });
  await night();
  await night();
  const files = copies().filter(({ source }) => source === 'file').map(({ kept, read }) => kept === read).toSorted();
  assert.deepEqual(files, [false, true]);
});

test('a clock that was set back counts for nothing, for the nights are counted', async () => {
  const { does, world, kestrel, gone } = await open();
  await does('kill');
  await kestrel.set('2026-12-08T10:00:00.000Z');
  await world.pass(A_DAY);
  await does('start');
  await world.pass(3 * MINUTE);
  assert.equal(gone().t3, 'all');
});

test('of a thread that was deleted in T3 nothing is let go', async () => {
  const { night, gone, t3, world } = await open();
  await t3('deletes', 'one');
  await world.pass(MINUTE);
  await night();
  assert.equal(gone().t3, 'none');
});

test('after going back to the copy all of it is there again, and nothing is told as lost, also of a thread that T3 deleted since', async () => {
  const { world, kestrel, night, held, opens, t3, takers } = await open();
  await night();
  await t3('says', 'one', 'second', 'The scanners come in January.');
  await world.pass(3 * MINUTE);
  const all = [...new Set(held())];
  await t3('deletes', 'one');
  const named = /records open restore "([^"]+)"/.exec((await opens('open restore', YES)).shown.join('\n'))![1]!;
  assert.equal((await opens(`open restore ${named}`, YES, YES)).code, 0);
  await world.pass(10 * MINUTE);
  assert.deepEqual([[...new Set(held())], takers.note().trouble.unread, takers.faults, kestrel.files('Halden').length], [all, 0, [], 1]);
});
