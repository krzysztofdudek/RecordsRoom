import assert from 'node:assert/strict';
import test from 'node:test';
import { missingFrom, settledOf } from '../../src/store/copies/domain/night.ts';
import { FLOOR } from '../../src/both/room/offers.ts';
import { openWorld, type World } from '../../sim/world.ts';

type Opened = { code: number; shown: string[] };
const [MINUTE, HOUR] = [60, 60 * 60];
const DAY = 24 * HOUR;
/** harbor keeps the archive, and mill brings to it. It is 09:30 there. */
const WORLD: World = { firstDay: '2026-12-15T08:30:00.000Z', seed: '15', computers: { harbor: { keys: ['harbor', 'mill'], cards: { 'Halden.json': { area: 1, name: 'Halden', agents_on: ['harbor', 'mill'], read_by: ['harbor', 'mill'] } }, at: 'harbor.example' } } };
const YES = 'the passphrase';
const ASKS = 'Passphrase for harbor:';
const said = (id: string, at = WORLD.firstDay) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: at, text: JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', timestamp: at, message: { role: 'user', content: 'The poster needs another blue.' } }) });

async function open(start = WORLD, saved?: Parameters<typeof openWorld>[2]) {
  const world = await openWorld(start, [], saved);
  const harbor = world.on('harbor');
  const brings = async (...ids: string[]) => { assert.deepEqual((await harbor.bring(ids.map((id) => said(id)), 'mill')).said, ids.map(() => 'here')); };
  const opens = async (word: string, ...typed: string[]) => (await harbor.opens(word, typed)).said as Opened;
  /** What the state says of the copies, and what it says before its lists. */
  const state = async () => {
    const { shown } = await opens('open', YES);
    const at = shown.indexOf('COPIES');
    return { copies: shown.slice(at + 1), says: shown.slice(3, shown.findIndex((line) => line.startsWith('COMPUTERS'))).filter(Boolean) };
  };
  return { world, harbor, brings, opens, state };
}
const FIRST = '2026-12-15T09:30:00.000Z';
const NIGHT = '2026-12-16T02:10:00.000Z';

test('the first copy comes within an hour, and then one each night at ten past three, each in the place of the one before', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one');
  assert.deepEqual(await state(), { copies: ['  on harbor   none yet'], says: [] });
  await world.pass(HOUR + MINUTE);
  assert.deepEqual(harbor.copy('Halden'), { at: FIRST, ids: ['one'] });
  await brings('two');
  await world.pass(16 * HOUR);
  assert.equal(harbor.copy('Halden')?.at, FIRST);
  await world.pass(HOUR);
  assert.deepEqual(harbor.copy('Halden'), { at: NIGHT, ids: ['one', 'two'] });
  assert.deepEqual(await state(), { copies: ['  on harbor   today, 03:10   read back, can be restored'], says: [] });
});

test('nothing is copied before the person has chosen a passphrase', async () => {
  const { world, harbor, opens } = await open({ ...WORLD, computers: { harbor: { ...WORLD.computers.harbor!, isNew: true } } });
  await world.pass(3 * HOUR);
  assert.equal(harbor.copy('Halden'), undefined);
  await opens('open', 'crate on the quay');
  await world.pass(HOUR + MINUTE);
  assert.ok(harbor.copy('Halden'));
});

test('a computer that slept over the night makes its copy within the hour after it woke', async () => {
  const { world, brings, harbor } = await open();
  await brings('one');
  await world.pass(2 * HOUR);
  await harbor.set('2026-12-18T07:00:00.000Z');
  await world.pass(HOUR + MINUTE);
  assert.ok(harbor.copy('Halden')!.at.startsWith('2026-12-18T0'), harbor.copy('Halden')!.at);
});

test('a writer that ends in the middle of a copy leaves the last one, and the next writer makes a new one', async () => {
  const { world, harbor, brings } = await open();
  await brings('one');
  await world.pass(HOUR + MINUTE);
  await brings('two');
  await world.pass(16 * HOUR + 35 * MINUTE);
  await harbor.fault('writer', '"copy"', 2);
  await world.pass(10 * MINUTE);
  assert.deepEqual(harbor.copy('Halden')?.ids, ['one', 'two']);
  await world.pass(HOUR);
  await brings('three');
  await world.pass(DAY - HOUR - 10 * MINUTE);
  await harbor.kill('writer', 'done');
  await world.pass(20 * MINUTE);
  assert.deepEqual([harbor.killed, harbor.copy('Halden')?.ids], [['writer'], ['one', 'two', 'three']]);
});

test('a copy that ends the writer again and again is left for an hour, and the state says meanwhile that it failed', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one');
  // The first step goes well, and notes that the copy was begun.
  await harbor.fault('writer', '"copy"', 3, 1);
  await world.pass(HOUR + MINUTE);
  assert.equal(harbor.copy('Halden'), undefined);
  assert.match((await state()).says[0]!, /^Today's copy, 10:30, failed/);
  await world.pass(HOUR);
  assert.deepEqual([harbor.copy('Halden')?.ids, (await state()).says], [['one'], []]);
});

test('the log says when the store ended its writer for its silence, after how long and at what', async () => {
  const { world, harbor } = await open();
  await world.pass(30 * MINUTE);
  await harbor.hold('writer');
  await world.pass(HOUR);
  assert.ok(harbor.log.some((line) => /^the writer was silent and was ended at \w+, after seconds 60$/.test(line)), harbor.log.join('\n'));
});

test('a writer that is started again has the ten minutes of the first one for its start, and then a minute for each step', async () => {
  const { world, harbor } = await open();
  const silent = () => harbor.log.filter((line) => line.startsWith('the writer was silent'));
  await world.pass(MINUTE);
  await harbor.hold('writer');
  const sent = await harbor.bring([said('one')], 'mill');
  // The next one stands still at its start.
  await harbor.hold('writer');
  await world.pass(MINUTE);
  assert.deepEqual(silent(), ['the writer was silent and was ended at take, after seconds 60']);
  await world.pass(8 * MINUTE);
  assert.equal(silent().length, 1);
  await harbor.release('writer');
  assert.deepEqual(sent.said, ['here']);
});

test('a copy that failed leaves the last one, the state says so, and it is tried again after an hour', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one');
  await world.pass(HOUR + MINUTE);
  await harbor.fill('copy', 1);
  await world.pass(16 * HOUR + 50 * MINUTE);
  assert.deepEqual((await state()).says, ["Today's copy, 03:10, failed: the disk of harbor is full. The one of 15 December, 10:30, stands."]);
  assert.equal(harbor.copy('Halden')?.at, FIRST);
  await world.pass(HOUR);
  assert.deepEqual([(await state()).says, harbor.copy('Halden')?.at], [[], '2026-12-16T03:10:00.000Z']);
  await harbor.unplug(true);
  await world.pass(DAY);
  assert.deepEqual((await state()).says, ["Today's copy, 04:10, failed: the folder that copies.txt names is not there. The one of 16 December, 04:10, stands."]);
});

test('a copy that lacks something, with nobody who took it out, does not count until the person has seen what is missing and said yes', async () => {
  const { world, harbor, brings, state, opens } = await open();
  await brings('one', 'two');
  await world.pass(HOUR + MINUTE);
  await harbor.spoil('Halden', 'older');
  await world.pass(17 * HOUR);
  assert.deepEqual(harbor.copy('Halden'), { at: FIRST, ids: ['one', 'two'] });
  const { says, copies } = await state();
  assert.deepEqual(says, ["Today's copy lacks 1 thing that the one of 15 December has, and nobody deleted or shortened them.", '  The older copies stay. See what is missing: records open copies accept']);
  assert.deepEqual(copies, ['  on harbor   yesterday, 10:30   read back, can be restored']);
  const SHOWN = [ASKS, "Today's copy, 03:10, lacks what the one of yesterday, 10:30, has:", '  Halden   mill   December 2026   1 thing', '', 'To bring it back into the archive: records open restore "yesterday, 10:30"', 'If you say yes, the older copy goes, and what is missing goes with it.', 'Type the passphrase again to let the new copy take its place, or press Enter to leave it:', ASKS];
  assert.deepEqual(await opens('open copies accept', YES, ''), { code: 0, shown: SHOWN });
  assert.equal(harbor.copy('Halden')?.at, FIRST);
  assert.deepEqual(await opens('open copies accept', YES, YES), { code: 0, shown: [...SHOWN, 'The copy of today, 03:10, counts now. The older one is gone.'] });
  assert.deepEqual([harbor.copy('Halden'), (await state()).says], [{ at: NIGHT, ids: ['one'] }, []]);
  assert.deepEqual(await opens('open copies accept', YES), { code: 0, shown: [ASKS, 'No copy waits for your yes.'] });
  await world.pass(DAY);
  assert.equal(harbor.copy('Halden')?.at, '2026-12-17T02:10:00.000Z');
});

test('while a copy that lacks something waits for a yes, no later night takes the place of the good one, however much newer came in, until what was missing is there again', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one', 'two');
  await world.pass(HOUR + MINUTE);
  await harbor.spoil('Halden', 'older');
  await world.pass(17 * HOUR);
  await brings('three', 'four', 'five');
  await world.pass(DAY);
  await world.pass(DAY);
  assert.deepEqual(harbor.copy('Halden'), { at: FIRST, ids: ['one', 'two'] });
  assert.equal((await state()).says[0], "Today's copy lacks 1 thing that the one of 15 December has, and nobody deleted or shortened them.");
});

test('what was missing is there again when the same file holds it again, under the name of an attachment or of its smaller form', () => {
  const holds = (path: string, things: number) => ({ path, counts: [{ area: 'Halden', computer: 'mill', month: '2026-12', things }] });
  const [sum, other] = ['a'.repeat(64), 'b'.repeat(64)];
  const before = [holds('areas/a1/records/2026-12-14.1.sqlite', 2), holds(`areas/a1/files/${sum}`, 1)];
  assert.deepEqual(missingFrom(before, [holds('areas/a1/records/2026-12-14.1.sqlite', 2), holds(`areas/a1/files/${sum}.${other}.webp`, 1)]), []);
  assert.deepEqual(missingFrom(before, [holds('areas/a1/records/2026-12-14.1.sqlite', 1), holds('areas/a1/records/2026-12-14.2.sqlite', 9), holds(`areas/a1/files/${sum}`, 1)]).map(({ things }) => things), [1]);
});

test('an attachment that stands in its area and in what is kept apart in it counts once, under the area', () => {
  const holds = (path: string, area: string) => ({ path, counts: [{ area, things: 1 }] });
  const [sum, other] = ['a'.repeat(64), 'b'.repeat(64)];
  const both = [holds(`areas/a1/files/${sum}.${other}.webp`, 'a1'), holds(`areas/a1/apart/files/${sum}`, 'a1/apart')];
  assert.deepEqual(settledOf(both), [holds(`areas/a1/files/${sum}`, 'a1')]);
  assert.deepEqual(missingFrom(settledOf([holds(`areas/a1/files/${sum}`, 'a1')]), settledOf([holds(`areas/a1/apart/files/${sum}`, 'a1/apart')])), []);
});

test('what the archive put apart itself is no loss', async () => {
  const { world, harbor, brings } = await open();
  const line = (id: string, content: unknown) => ({ ...said(id), text: JSON.stringify({ type: id === 'call' ? 'assistant' : 'user', uuid: id, sessionId: 'returns', timestamp: WORLD.firstDay, message: { role: id === 'call' ? 'assistant' : 'user', content } }) });
  await brings('one');
  await harbor.bring([line('call', [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/returns/letter.txt' } }])], 'mill');
  await world.pass(HOUR + MINUTE);
  assert.deepEqual(harbor.copy('Halden')?.ids, ['one', 'call']);
  await harbor.bring([line('back', [{ type: 'tool_result', tool_use_id: 't1', content: 'PESEL: 44051401359' }])], 'mill');
  assert.equal(harbor.apart('Halden').held.length, 2);
  await world.pass(17 * HOUR);
  assert.deepEqual(harbor.copy('Halden'), { at: NIGHT, ids: ['one'] });
});

test('no agent lets a copy through, and the person does from any computer', async () => {
  const { world, harbor, brings } = await open();
  await brings('one', 'two');
  await world.pass(HOUR + MINUTE);
  await harbor.spoil('Halden', 'older');
  await world.pass(17 * HOUR);
  const { code } = (await harbor.opens('open copies accept', undefined, { who: 'an agent' as const })).said as Opened;
  const other = (await harbor.opens('open copies accept', [YES, YES], { from: 'mill' })).said as Opened;
  assert.deepEqual([code, other.code, other.shown.at(-1)], [4, 0, 'The copy of today, 03:10, counts now. The older one is gone.']);
});

test('a copy for which there is no room beside what has to stay free is not begun, or not gone on with, and the older one stands', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one');
  await world.pass(HOUR + MINUTE);
  await brings('two');
  await harbor.storeHas(FLOOR);
  await world.pass(17 * HOUR);
  assert.deepEqual((await state()).says, ["Today's copy, 03:10, failed: the disk of harbor is full. The one of 15 December, 10:30, stands."]);
  // Somebody else takes the room while the next one is made.
  await harbor.storeHas();
  await world.pass(38 * MINUTE);
  await harbor.hold('writer');
  await world.pass(MINUTE + 30);
  // It was begun, and its next step waits.
  await Promise.all([harbor.release('writer'), harbor.hold('writer')]);
  await harbor.storeHas(0);
  await harbor.release('writer');
  assert.deepEqual([(await state()).says, harbor.copy('Halden')?.at], [["Today's copy, 04:10, failed: the disk of harbor is full. The one of 15 December, 10:30, stands."], FIRST]);
  await brings('three');
  assert.equal(harbor.held('Halden').length, 3);
  await harbor.storeHas();
  await world.pass(HOUR + MINUTE);
  assert.deepEqual([(await state()).says, harbor.copy('Halden')?.ids], [[], ['one', 'two', 'three']]);
});

test('a week that cannot be read stands in the state, also when no copy ever had it, and fails no night', async () => {
  for (const hasCopy of [false, true]) {
    const { world, harbor, brings, state } = await open();
    await brings('one');
    if (hasCopy) await world.pass(HOUR + MINUTE);
    await harbor.spoil('Halden', 'shut');
    await world.pass(18 * HOUR);
    const { says, copies } = await state();
    assert.deepEqual(says, hasCopy ? ['Part of the week of 14 December 2026 cannot be read. The copy on harbor has it whole.', '  To go back to that copy: records open restore "today, 03:10"'] : ['Part of the week of 14 December 2026 cannot be read, and no copy on harbor has it.']);
    assert.match(copies[0]!, /today, 03:10/);
  }
});

test('a thing that cannot be read in a week that is still open stands in the state', async () => {
  const { world, harbor, brings, state } = await open();
  await brings('one', 'two');
  await harbor.spoil('Halden', 'a line');
  await world.pass(HOUR + MINUTE);
  assert.deepEqual((await state()).says, ['Part of the week of 14 December 2026 cannot be read, and no copy on harbor has it.']);
});
