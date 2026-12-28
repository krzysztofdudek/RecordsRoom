import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

type Opened = { code: number; shown: string[] };
type Answer = { looked: string; upTo?: string; results?: unknown[]; lines: string[] };
const [MINUTE, HOUR] = [60, 60 * 60];
const YES = 'the passphrase';
const ASKS = 'Passphrase for kestrel:';
const QUESTION = ['', 'Type the passphrase to go back, or press Enter to leave it:', ASKS];

/** Kestrel keeps the archive for itself and for mill. The copy of today, 10:30, has what was said at 09:30, and one more word came after it. */
async function open() {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const does = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  for (const project of PROJECTS) await does('t3', 'project', ...project);
  await does('t3', 'thread', 'one', 'returns', 'The pilot');
  await does('t3', 'says', 'one', 'first', 'When does the pilot start?');
  await kestrel.taker('start');
  await world.pass(HOUR + 2 * MINUTE);
  await does('t3', 'says', 'one', 'second', 'The scanners come in January.');
  await world.pass(3 * MINUTE);
  const opens = async (word: string, ...typed: string[]) => (await kestrel.opens(word, typed)).said as Opened;
  const finds = async (word: string) => (await kestrel.ask('Halden', { words: [word] })).said as Answer;
  const says = async () => (await opens('open', YES)).shown.slice(3).filter((line) => line.startsWith('The archive') || line.startsWith('  on '));
  assert.equal((await finds('scanners')).results?.length, 1);
  assert.ok(kestrel.copy('Halden')!.ids.length > 0);
  return { world, kestrel, does, opens, finds, says };
}
const NAMED = 'open restore today, 10:30';
const SHOWN = [ASKS, 'The copy on kestrel is of today, 10:30. The archive goes back to that.', '  Comes again     what kestrel and mill brought later.', '  Stays           what you chose since then, and which computers may come.', 'The archive that is replaced stays beside it for a day.', ...QUESTION];
const GOES = 'The archive goes back to the copy of today, 10:30, now. The state says when it is done: records open';

test('the archive goes back to its copy once the person says yes, and what came later comes again, also of a thread that T3 does not have any more', async () => {
  const { world, kestrel, does, opens, finds, says } = await open();
  const before = kestrel.held('Halden').map(({ id }) => id);
  const { ids } = kestrel.copy('Halden')!;
  assert.ok(before.length > ids.length);
  const { results: pilot } = await finds('pilot');
  await does('t3', 'deletes', 'one');
  assert.deepEqual(await opens(NAMED, YES, YES), { code: 0, shown: [...SHOWN, GOES] });
  assert.deepEqual([kestrel.held('Halden').map(({ id }) => id), kestrel.replaced('Halden')], [ids, before]);
  // Nobody hears that all was looked through before the taker has brought it again.
  assert.equal((await finds('scanners')).looked, 'nobody');
  await world.pass(5);
  const { upTo = '', results } = await finds('scanners');
  assert.deepEqual([upTo <= kestrel.copy('Halden')!.at, results?.length], [true, 0]);
  await world.pass(5 * MINUTE);
  const later = await finds('scanners');
  assert.deepEqual([later.results?.length, (await finds('pilot')).results, later.upTo! > upTo], [1, pilot, true]);
  assert.deepEqual(await says(), ['The archive went back to the copy of today, 10:30. That was done today, 10:35. The one that was replaced stays beside it for a day.', '  on kestrel   today, 10:30   read back, can be restored']);
  await world.pass(26 * HOUR);
  assert.deepEqual([kestrel.replaced('Halden'), (await says()).length, (await finds('scanners')).results?.length], [undefined, 1, 1]);
});

test('what the person chose since the copy stays: another passphrase, and which computer may come', async () => {
  const { kestrel, opens } = await open();
  await opens('passphrase', 'crate on the quay');
  await kestrel.joins('finch');
  await kestrel.takeBack('mill');
  assert.equal((await opens(NAMED, 'crate on the quay', 'crate on the quay')).code, 0);
  assert.deepEqual([(await opens('open', YES)).code, (await opens('open', 'crate on the quay')).code], [1, 0]);
  const { shown } = await opens('open', 'crate on the quay');
  assert.deepEqual([shown.some((line) => line.startsWith('  finch')), shown.some((line) => line.startsWith('  mill'))], [true, false]);
});

test('whoever types Enter leaves the archive as it is, and another moment is no copy', async () => {
  const { kestrel, opens } = await open();
  const before = kestrel.held('Halden');
  assert.deepEqual(await opens(NAMED, YES, ''), { code: 0, shown: SHOWN });
  const NONE = 'The copy on kestrel is of today, 10:30. To go back to it type: records open restore "today, 10:30"';
  for (const word of ['open restore yesterday, 03:10', 'open restore']) assert.deepEqual(await opens(word, YES), { code: 1, shown: [ASKS, NONE] });
  assert.deepEqual([kestrel.held('Halden'), kestrel.replaced('Halden')], [before, undefined]);
});

test('a copy with a damaged file, or a disk without room for it, and nothing is changed, and the state says why', async () => {
  for (const [spoil, why] of [['spoilCopy', 'a file of the copy is damaged'], ['storeHas', 'the disk of kestrel is full']] as const) {
    const { kestrel, opens, says } = await open();
    const before = kestrel.held('Halden');
    await (spoil === 'spoilCopy' ? kestrel.spoilCopy() : kestrel.storeHas(0));
    assert.equal((await opens(NAMED, YES, YES)).code, 0);
    assert.deepEqual([kestrel.held('Halden'), (await says())[0]], [before, `The archive did not go back to the copy of today, 10:30: ${why}. Nothing was changed.`]);
  }
});

test('a writer that ends while the archive goes back begins with that again', async () => {
  const { world, kestrel, opens } = await open();
  const { ids } = kestrel.copy('Halden')!;
  await kestrel.fault('writer', '"do":"copy"', 2);
  await opens(NAMED, YES, YES);
  assert.ok(kestrel.held('Halden').length > ids.length);
  await world.pass(HOUR);
  assert.ok(kestrel.replaced('Halden'));
});
