import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

type Opened = { code: number; shown: string[] };
type Answer = { looked: string; reason?: string; upTo?: string; results?: unknown[]; lines: string[] };
const MINUTE = 60;
const word = (n: number) => String.fromCharCode(n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255);
const crc = (text: string) => {
  let c = ~0;
  for (const sign of text) {
    c ^= sign.charCodeAt(0);
    for (let bit = 0; bit < 8; bit++) c = c >>> 1 ^ 0xedb88320 & -(c & 1);
  }
  return ~c >>> 0;
};
/** The first bytes of a PNG of 64 by 48 points, and then words. The store of the simulator looks at no more of it. */
const picture = (of: string) => {
  const first = `IHDR${word(64)}${word(48)}\x08\x02\x00\x00\x00`;
  return `\x89PNG\r\n\x1a\n${word(13)}${first}${word(crc(first))}${` ${of}`.repeat(8)}`;
};
const { kestrel: KESTREL } = THREADS.computers;
const NEW = { ...THREADS, computers: { ...THREADS.computers, kestrel: { ...KESTREL!, isNew: true as const } } };
const CHOOSE = ['This archive is new and empty.', 'Choose a passphrase. It opens all areas, and it deletes. Only you should know it.', 'Passphrase:'];
const BEGINS = 'It begins now, the latest conversations first.';
const AT_KESTREL = 'Passphrase for kestrel:';

/** Kestrel keeps the archive for itself and for mill, and T3 there has one thread. */
async function open(start: typeof THREADS = THREADS, saved?: Parameters<typeof openWorld>[2]) {
  const world = await openWorld(start, [], saved);
  const kestrel = world.on('kestrel');
  const does = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  const begins = async () => {
    for (const project of PROJECTS) await does('t3', 'project', ...project);
    await does('t3', 'thread', 'one', 'returns', 'The pilot');
    await does('t3', 'says', 'one', 'asks', 'When does the pilot start?');
    await kestrel.taker('start');
    await world.pass(3 * MINUTE);
  };
  const opens = async (...given: Parameters<typeof kestrel.opens>) => (await kestrel.opens(...given)).said as Opened;
  const find = async (word = 'start') => {
    const { said } = await kestrel.ask('Halden', { words: [word] });
    return (typeof said === 'string' ? { reason: said } : said) as Answer;
  };
  return { world, kestrel, begins, opens, find };
}

test('nothing comes in and nobody gets an answer before a passphrase is chosen, and then all that waited comes in', async () => {
  const { world, kestrel, begins, opens, find } = await open(NEW);
  await begins();
  const before = (await kestrel.records([{ source: 't3', place: 'one' }], { words: ['start'] })).said as Answer;
  assert.deepEqual([before.reason, before.lines[0]], ['not-set-up', 'Nobody could look: the person has not set the archive up yet. Tell them: records open. This does not mean there is nothing.']);
  assert.deepEqual([kestrel.held('Halden'), kestrel.held('Studio')], [[], []]);
  assert.deepEqual(await opens('open', ['  ', 'crate on the quay']), { code: 0, shown: [...CHOOSE, 'A passphrase has at least one sign.', 'Passphrase:', BEGINS] });
  await world.pass(5 * MINUTE);
  assert.equal((await find()).results?.length, 1);
  assert.deepEqual((await opens('open', ['crate on the quay'])).code, 0);
});

test('whoever leaves without a passphrase has chosen none', async () => {
  const { begins, opens, find } = await open(NEW);
  await begins();
  assert.deepEqual(await opens('open', []), { code: 1, shown: CHOOSE });
  assert.equal((await find()).reason, 'not-set-up');
});

test('an archive that took things in before there was a passphrase keeps them all, and gives them once one is chosen', async () => {
  const first = await open();
  await first.begins();
  const held = first.kestrel.held('Halden');
  assert.ok(held.length > 0);
  const saved = first.world.saves();
  // As an earlier release left it: things on the disk, and no passphrase.
  delete saved.computers.kestrel!.disk.passphrase;
  const { world, kestrel, opens, find } = await open(NEW, saved);
  await world.pass(MINUTE);
  assert.deepEqual(kestrel.held('Halden'), held);
  assert.equal((await find()).reason, 'not-set-up');
  // It is not empty, and does not say so.
  assert.deepEqual(await opens('open', ['crate on the quay']), { code: 0, shown: [...CHOOSE.slice(1), BEGINS] });
  await kestrel.taker('start');
  await world.pass(5 * MINUTE);
  assert.deepEqual(kestrel.held('Halden'), held);
  assert.equal((await find()).results?.length, 1);
});

test('with the passphrase the state is shown, with each computer, the areas it brings for and its last word', async () => {
  const { begins, opens } = await open();
  await begins();
  const { code, shown } = await opens('open', ['wrong', 'the passphrase']);
  assert.deepEqual([code, shown.slice(0, 3)], [0, [AT_KESTREL, 'That is not the passphrase.', AT_KESTREL]]);
  const state = shown.slice(3);
  assert.match(state[0]!, /^Records Room on kestrel · .*15 December 2026, 09:3\d$/);
  assert.ok(state.some((line) => /^COMPUTERS +works for +last word$/.test(line)));
  assert.ok(state.some((line) => /^  kestrel +Halden, Studio +.*09:3\d$/.test(line)), state.join('\n'));
  assert.ok(state.some((line) => /^  mill +Halden.* +none yet$/.test(line)), state.join('\n'));
});

test('five wrong passphrases shut that computer out for a quarter of an hour, and no other one', async () => {
  const { world, opens } = await open();
  const wrong = await opens('open', ['1', '2', '3', '4', '5', 'the passphrase'], { from: 'mill' });
  assert.deepEqual([wrong.code, wrong.shown.at(-1)], [1, 'Five wrong passphrases came from mill. It waits until 09:45.']);
  assert.equal((await opens('open', ['the passphrase'])).code, 0);
  await world.pass(14 * MINUTE);
  assert.equal((await opens('open', ['the passphrase'], { from: 'mill' })).code, 1);
  await world.pass(2 * MINUTE);
  assert.equal((await opens('open', ['the passphrase'], { from: 'mill' })).code, 0);
});

test('a new passphrase is set on the archive\'s own computer alone, holds at once, and the state says that it was set', async () => {
  const { opens } = await open();
  assert.deepEqual(await opens('passphrase', ['another'], { from: 'mill' }), { code: 4, shown: ['Only kestrel takes a new passphrase. Type there: records passphrase'] });
  assert.deepEqual(await opens('passphrase', ['another']), { code: 0, shown: ['New passphrase:', 'Set, today, 09:30. The state shows this.'] });
  assert.deepEqual([(await opens('open', ['the passphrase'])).code, (await opens('open', ['another'])).shown.some((line) => line.startsWith('A new passphrase was set '))], [1, true]);
});

test('the first passphrase is chosen on the archive\'s own computer alone', async () => {
  const { opens, find } = await open(NEW);
  assert.deepEqual(await opens('open', ['mine'], { from: 'mill' }), { code: 4, shown: ['Only kestrel takes a new passphrase. Type there: records open'] });
  assert.equal((await find()).reason, 'not-set-up');
});

test('inside an agent\'s program, and where nobody can type, no passphrase is asked for and none is set', async () => {
  const { opens, find } = await open(NEW);
  const named = (source: string) => ({ who: { conversations: [{ source, place: 'one' }] } });
  for (const word of ['open', 'passphrase']) {
    for (const [asks, whose] of [[named('claude-code'), 'Claude Code'], [named('t3'), 'T3 Code'], [{ who: 'an agent' as const }, "an agent's program"]] as const) {
      assert.deepEqual(await opens(word, ['mine'], asks), { code: 4, shown: [`This terminal belongs to ${whose}, and what you see here an agent reads. Open a terminal of your own.`] });
    }
    assert.deepEqual(await opens(word, undefined), { code: 4, shown: [`A passphrase is typed in a terminal, and this is none. Open one of your own, and type: records ${word}`] });
  }
  assert.equal((await find()).reason, 'not-set-up');
});

test('after a restart the archive says up to when each computer had brought everything, before any of them speaks', async () => {
  const first = await open();
  await first.begins();
  await first.kestrel.beat('mill');
  const { looked, upTo } = await first.find('forklift');
  const again = await open(THREADS, first.world.saves());
  await again.world.pass(10 * MINUTE);
  const later = await again.find('forklift');
  assert.deepEqual([looked, later.looked, later.upTo], ['through', 'through', upTo]);
});

test('the first passphrase of a new archive writes the word that makes pictures smaller, once: a deleted file stays deleted', async () => {
  const { world, kestrel, begins, opens } = await open(NEW);
  await begins();
  await opens('open', ['crate on the quay']);
  const t3 = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  const look = async (name: string) => {
    await t3('t3', 'file', `/work/returns/${name}.png`, picture(name));
    await t3('t3', 'entry', 'one', name, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: `/work/returns/${name}.png` });
    await world.pass(70 * MINUTE);
  };
  await look('hall');
  assert.equal(kestrel.smaller('Halden').length, 1);
  await kestrel.smallerFile();
  await opens('open', ['crate on the quay']);
  await look('door');
  assert.deepEqual([kestrel.smaller('Halden').length, kestrel.files('Halden').length], [1, 1]);
});
