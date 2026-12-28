import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

type Opened = { code: number; shown: string[] };
type Answer = { looked: string; upTo?: string; results?: unknown[]; lines: string[] };
const [MINUTE, HOUR] = [60, 60 * 60];
/** More than a day, in which the taker looks at nothing: each of its minutes would cost more than all that the archive does in the hour around it. */
const A_DAY = 26 * HOUR;
const YES = 'the passphrase';
const ASKS = 'Passphrase for kestrel:';
const QUESTION = ['', 'Type the passphrase to go back, or press Enter to leave it:', ASKS];

/** Kestrel keeps the archive for itself and for mill. The copy of today, 10:30, has what was said at 09:30, and one more word came after it. */
async function open() {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const does = kestrel.taker as (does: 't3' | 'kill' | 'start', ...given: unknown[]) => Promise<void>;
  for (const project of PROJECTS) await does('t3', 'project', ...project);
  await does('t3', 'thread', 'one', 'returns', 'The pilot');
  await does('t3', 'says', 'one', 'first', 'When does the pilot start?');
  await does('start');
  await world.pass(HOUR + 2 * MINUTE);
  await does('t3', 'says', 'one', 'second', 'The scanners come in January.');
  await world.pass(3 * MINUTE);
  const opens = async (word: string, ...typed: string[]) => (await kestrel.opens(word, typed)).said as Opened;
  const finds = async (word: string) => (await kestrel.ask('Halden', { words: [word] })).said as Answer;
  const says = async () => (await opens('open', YES)).shown.slice(3).filter((line) => line.startsWith('The archive') || line.startsWith('  on '));
  assert.equal((await finds('scanners')).results?.length, 1);
  assert.ok(kestrel.copy('Halden')!.ids.length > 0);
  const quietDay = async () => {
    await does('kill');
    await world.pass(A_DAY);
    await does('start');
  };
  return { world, kestrel, does, opens, finds, says, quietDay };
}
const NAMED = 'open restore today, 10:30';
const SHOWN = [ASKS, 'The copy on kestrel is of today, 10:30. The archive goes back to that.', '  Comes again     what kestrel and mill brought later, as far as they still have it.', '  Stays           your passphrase, the keys of your computers and what each may, as they are now.', 'The archive that is replaced stays beside it for a day.', ...QUESTION];
const GOES = 'The archive goes back to the copy of today, 10:30. The state says when it is done: records open';

test('the archive goes back to its copy once the person says yes, and what came later comes again, also of a thread that T3 does not have any more', async () => {
  const { world, kestrel, does, opens, finds, says, quietDay } = await open();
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
  await quietDay();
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

const [STATE, ORDERS, BOTH] = [['state'], ['orders'], ['state', 'orders']] as const;
const WHAT = { state: 'What the archive notes for itself cannot be read.', orders: 'What you ordered cannot be read: your passphrase, the keys of your computers and what each may.', 'state orders': 'What the archive notes for itself cannot be read, and neither can what you ordered: your passphrase, the keys of your computers and what each may.' };
const STILL = 'What was said lies in other files. Until this is mended nothing comes in and nobody gets an answer, and the computers keep what they have.';
/** One of the files is damaged that the writer cannot start without, and the writer ends over it. */
async function broken(...files: readonly ('state' | 'orders')[]) {
  const all = await open();
  for (const one of files) await all.kestrel.breakOwn(one);
  await all.world.pass(2 * MINUTE);
  return all;
}

for (const files of [STATE, ORDERS, BOTH]) {
  const name = files.join(' ') as keyof typeof WHAT;
  const isOrders = name !== 'state';
  test(`the archive stands still without what it cannot start without, says so, and only that goes back at the person's word: ${name}`, async () => {
    const { world, kestrel, does, opens, finds, quietDay } = await broken(...files);
    const before = kestrel.held('Halden');
    const { code, shown } = await opens('open');
    assert.deepEqual([code, shown.slice(2)], [1, [`The archive stands still. ${WHAT[name]}`, STILL, '  Bring it back from the copy of today, 10:30: records open restore "today, 10:30"', ...isOrders ? ['  The passphrase is the one that you had then.'] : []]]);
    const nobody = (await kestrel.records([{ source: 't3', place: 'one' }], { words: ['scanners'] })).said as Answer & { reason?: string };
    assert.deepEqual([nobody.looked, nobody.reason, nobody.lines], ['nobody', 'broken', ['Nobody could look: the archive stands still, because a file of its own cannot be read. Tell the person: records open. This does not mean there is nothing.']]);
    // Nothing goes back by itself, however long nobody says a word, and what is said meanwhile waits.
    await does('t3', 'says', 'one', 'third', 'The crates stand on the quay.');
    await world.pass(5 * MINUTE);
    await quietDay();
    assert.deepEqual([kestrel.held('Halden'), (await opens('open')).code], [before, 1]);
    const named = 'open restore yesterday, 10:30';
    const asked = [ASKS, 'The copy on kestrel is of yesterday, 10:30. Only what cannot be read goes back to that.', '  Stays           everything that came in.', ...isOrders ? ['  Goes back       your passphrase, the keys of your computers and what each may.', '  Do once more    what you changed of these since then. A key that ended since then counts again.'] : [], 'What cannot be read stays beside it for a day.', ...QUESTION];
    assert.deepEqual(await opens(named, YES, ''), { code: 0, shown: asked });
    assert.equal((await opens(named, 'not the passphrase')).code, 1);
    assert.equal((await opens('open')).code, 1);
    assert.deepEqual(await opens(named, YES, YES), { code: 0, shown: [...asked, 'What cannot be read goes back to the copy of yesterday, 10:30. The state says when it is done: records open'] });
    await world.pass(5 * MINUTE);
    // All that came in is there once, with what came since the copy and what waited.
    const ids = kestrel.held('Halden').map(({ id }) => id);
    assert.deepEqual([ids.slice(0, before.length), new Set(ids).size], [before.map(({ id }) => id), ids.length]);
    assert.deepEqual([(await finds('scanners')).results?.length, (await finds('crates')).results?.length], [1, 1]);
    assert.match((await opens('open', YES)).shown[3]!, /^What .* went back to the copy of yesterday, 10:30\. That was done today, \d\d:\d\d\. What could not be read stays beside it for a day\.$/);
    await quietDay();
    assert.ok(kestrel.copy('Halden')!.ids.length > before.length);
  });
}

test('orders that cannot be read come back as they were at night, with the passphrase of then', async () => {
  const { world, kestrel, opens } = await open();
  await opens('passphrase', 'crate on the quay');
  await kestrel.breakOwn('orders');
  await world.pass(2 * MINUTE);
  const said = await opens(NAMED, 'crate on the quay');
  assert.deepEqual([said.code, said.shown.includes('That is not the passphrase.')], [1, true]);
  assert.equal((await opens(NAMED, YES, YES)).code, 0);
  assert.deepEqual([(await opens('open', YES)).code, (await opens('open', 'crate on the quay')).code], [0, 1]);
});

test('without a copy the person hears that, is asked for no passphrase, and nothing is made anew', async () => {
  const { world, kestrel, opens } = await broken('orders');
  await kestrel.unplug(true);
  await kestrel.kill('writer', 'before');
  await world.pass(2 * HOUR);
  for (const word of ['open', NAMED, 'passphrase', 'open copies accept']) {
    const { code, shown } = await opens(word, YES);
    assert.deepEqual([code, shown.at(-1)], [1, '  No copy on kestrel has it. If the copies lie on a disk that is away, connect it: the archive sees it within an hour.'], word);
  }
  // The folder is there again, and within the hour the archive says so.
  await kestrel.unplug(false);
  await world.pass(HOUR);
  assert.equal((await opens(NAMED, YES, YES)).code, 0);
  assert.equal((await opens('open', YES)).code, 0);
});
