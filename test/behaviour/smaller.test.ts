import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';
import { FLOOR } from '../../src/both/room/offers.ts';
import { sumOf as sumOfBytes } from '../../src/taker/bringing/offers.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const YES = 'the passphrase';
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
const [HALL, RAMP, DOOR] = ['the hall', 'the ramp', 'the door'].map(picture) as [string, string, string];
const NOT_PNG = `GIF89a${' the yard'.repeat(8)}`;
const sumOf = (text: string) => sumOfBytes(Buffer.from(text, 'latin1'));
const MINE = 'one-a7000000-0000-4000-8000-0000000000a1';
const ATTACHED = '/home/alice/.t3/userdata/attachments';
const looksAt = (path: string, id: string) => ['entry', 'one', id, 'dynamic_tool', { toolName: 'view', input: {}, viewedImagePath: path }];
const gives = (text: string, id = 'gives') => ['says', 'one', id, 'Here is the plan.', { attachments: [{ type: 'image', id: MINE, name: 'plan.png', mimeType: 'image/png', sizeBytes: text.length }] }];
const file = (path: string, text: string) => ['file', path, text];
const mine = (text: string) => file(`${ATTACHED}/${MINE}.png`, text);
const plan = (name: string, text: string) => [file(`/work/returns/${name}.png`, text), looksAt(`/work/returns/${name}.png`, name)];

type Act = unknown[];
type Page = { lines: string[] };
type Opened = { shown: string[] };
/** Kestrel with a thread in Halden, all of `first` in it. `before` is said of its pictures before anything happens. */
async function open(first: Act[] = [], before: { word?: string | undefined } & Record<string, unknown> = {}) {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  const t3 = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  const does = async (...acts: Act[]) => { for (const act of acts) await t3('t3', ...act); };
  const minutes = (n = 1) => world.pass(n * MINUTE);
  const { word, ...wrong } = { word: 'smaller' as string | undefined, ...before };
  await kestrel.smallerFile(word);
  await kestrel.pictures(wrong);
  await does(...PROJECTS.map((one) => ['project', ...one]), ['thread', 'one', 'returns', 'The pilot']);
  await kestrel.taker('start');
  await minutes(2);
  await does(...first);
  await minutes(3);
  const smaller = () => kestrel.smaller('Halden').toSorted();
  const originals = () => kestrel.files('Halden').toSorted();
  const opens = async (what: string, ...typed: string[]) => (await kestrel.opens(what, typed)).said as Opened;
  /** What a reader gets of the conversation in which a row stands. */
  const read = async (id: string) => {
    const { key } = kestrel.held('Halden').find((one) => one.id.endsWith(`/${id}`))! as unknown as { key: string };
    return ((await kestrel.ask('Halden', { read: key })).said as Page).lines.flatMap((line) => line.split('\n')).filter((line) => line.includes('[picture'));
  };
  return { world, kestrel, does, minutes, smaller, originals, opens, read };
}
const sums = (...texts: string[]) => texts.map(sumOf).toSorted();

test('a picture that an agent looked at stands smaller, and the answer says so; one that the person gave, also when an agent looked at the same, and one that is no PNG stay as they came', async () => {
  const { smaller, originals, read, kestrel, minutes } = await open([...plan('hall', HALL), mine(RAMP), gives(RAMP), ...plan('ramp', RAMP), ...plan('yard', NOT_PNG)]);
  assert.deepEqual([smaller(), originals()], [sums(HALL), sums(RAMP, NOT_PNG)]);
  const now = 8 + Math.floor(HALL.length / 2);
  assert.deepEqual(await read('hall'), [`       [picture, made smaller: ${now} bytes in place of ${HALL.length}]`]);
  assert.deepEqual(await read('yard'), []);
  // No computer brings it again.
  const parts = kestrel.takers.parts.filter(({ bytes }) => bytes).length;
  await minutes(70);
  assert.deepEqual([kestrel.takers.parts.filter(({ bytes }) => bytes).length, smaller(), kestrel.takers.note().waits], [parts, sums(HALL), 0]);
});

test('when the person gives a picture that was made smaller, the original comes in again and takes its place, and stays', async () => {
  const { does, minutes, smaller, originals, kestrel, read } = await open(plan('hall', HALL));
  assert.deepEqual([smaller(), originals()], [sums(HALL), []]);
  await does(mine(HALL), gives(HALL));
  await minutes(70);
  assert.deepEqual([smaller(), originals(), await read('hall'), kestrel.takers.note().waits], [[], sums(HALL), [], 0]);
});

test('one whose original nobody has any more comes in without it, and the smaller one stays', async () => {
  const { does, minutes, smaller, originals, kestrel } = await open(plan('hall', HALL));
  await does(['file', '/work/returns/hall.png'], ['says', 'one', 'late', 'Here is the plan.', { attachments: [{ type: 'image', id: MINE, name: 'plan.png', mimeType: 'image/png', sizeBytes: HALL.length }] }]);
  await minutes(3);
  assert.deepEqual([smaller(), originals(), kestrel.held('Halden').some(({ id }) => id.endsWith('/late'))], [sums(HALL), [], true]);
});

test('an archive of an earlier release has no file, and keeps every original, until somebody writes the word while the store runs', async () => {
  const { kestrel, minutes, smaller, originals } = await open(plan('hall', HALL), { word: undefined });
  await minutes(130);
  assert.deepEqual([smaller(), originals()], [[], sums(HALL)]);
  await kestrel.smallerFile('smaller\n');
  await minutes(70);
  assert.deepEqual([smaller(), originals()], [sums(HALL), []]);
});

for (const word of ['', 'whole', 'Smaller']) {
  test(`every picture stays when the file says "${word}"`, async () => {
    const { minutes, smaller, originals } = await open(plan('hall', HALL), { word });
    await minutes(130);
    assert.deepEqual([smaller(), originals()], [[], sums(HALL)]);
  });
}

test('when the file is deleted while the store runs, what comes after stays whole, also the one that was being made', async () => {
  const { does, kestrel, minutes, smaller, originals } = await open(plan('hall', HALL), { slow: true });
  await kestrel.smallerFile();
  await kestrel.pictures({});
  await does(...plan('door', DOOR));
  await minutes(190);
  assert.deepEqual([smaller(), originals()], [[], sums(HALL, DOOR)]);
  await kestrel.smallerFile('smaller');
  await minutes(190);
  assert.deepEqual([smaller(), originals()], [sums(HALL, DOOR), []]);
});

test('without memory nothing is begun and none is marked', async () => {
  const { kestrel, minutes, smaller } = await open(plan('hall', HALL), { short: true });
  await minutes(70);
  assert.deepEqual(smaller(), []);
  await kestrel.pictures({});
  await minutes(70);
  assert.deepEqual(smaller(), sums(HALL));
});

test('when the program fails its trial the log has one line, none is marked, and the next writer tries again', async () => {
  const { kestrel, minutes, smaller } = await open(plan('hall', HALL), { broken: true });
  await minutes(130);
  assert.deepEqual([smaller(), kestrel.log.filter((line) => line.startsWith('pictures'))], [[], ['pictures are not made smaller, for the program for that failed its trial']]);
  await kestrel.pictures({});
  await minutes(70);
  assert.deepEqual(smaller(), []);
  await kestrel.kill('writer', 'before');
  await minutes(70);
  assert.deepEqual(smaller(), sums(HALL));
});

test('one over which the program ended without a word is not begun again, and the next one is', async () => {
  const { does, minutes, smaller, originals } = await open(plan('hall', HALL), { silent: true });
  await does(...plan('door', DOOR));
  await minutes(130);
  assert.deepEqual([smaller(), originals()], [sums(DOOR), sums(HALL)]);
});

test('a writer that is killed with a picture under way leaves the original, which is not begun again', async () => {
  const { kestrel, minutes, smaller, originals } = await open(plan('hall', HALL), { slow: true });
  await kestrel.kill('writer', 'before');
  await minutes(5);
  await kestrel.pictures({});
  await minutes(130);
  assert.deepEqual([smaller(), originals()], [[], sums(HALL)]);
});

test('without room for the next night on the disk nothing is made smaller', async () => {
  const { kestrel, minutes, smaller } = await open([], {});
  await kestrel.storeHas(FLOOR + 1000);
  const t3 = kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>;
  for (const act of plan('hall', HALL)) await t3('t3', ...act);
  await minutes(3);
  assert.deepEqual(smaller(), []);
  await kestrel.storeHas();
  await minutes(130);
  assert.deepEqual(smaller(), sums(HALL));
});

test('the night before it has the original, which going back brings, and it is made smaller once more; the night after it lacks nothing', async () => {
  const { world, kestrel, minutes, smaller, originals, opens } = await open(plan('hall', HALL), { word: undefined });
  await minutes(60);
  assert.ok(kestrel.copy('Halden'));
  await kestrel.smallerFile('smaller');
  await minutes(70);
  assert.deepEqual(smaller(), sums(HALL));
  await kestrel.smallerFile();
  const named = /of (today, \d\d:\d\d)/.exec((await opens('open restore today', YES)).shown.join('\n'))?.[1];
  await opens(`open restore ${named}`, YES, YES);
  await minutes(5);
  assert.deepEqual([smaller(), originals()], [[], sums(HALL)]);
  await kestrel.smallerFile('smaller');
  await minutes(70);
  assert.deepEqual(smaller(), sums(HALL));
  await world.pass(24 * HOUR);
  const state = (await opens('open', YES)).shown.join('\n');
  assert.ok(state.includes('read back, can be restored') && !state.includes('lacks'), state);
});

test('a piece over which the writer ends, read to find out who names a picture, does not end it for ever', async () => {
  const { world, kestrel } = await open(plan('hall', HALL), { word: undefined });
  await kestrel.spoil('Halden', 'chokes');
  await kestrel.smallerFile('smaller');
  await world.pass(6 * HOUR);
  const starts = () => kestrel.life.filter((one) => one === 'writer started').length;
  const before = starts();
  assert.ok(before > 1, 'the writer did end over it');
  await world.pass(24 * HOUR);
  assert.equal(starts(), before);
});

test('what a damaged line still names stays as it came, and the other pictures of its area are made smaller', async () => {
  const { kestrel, minutes, smaller, originals } = await open([...plan('hall', HALL), ...plan('door', DOOR)], { word: undefined });
  await kestrel.spoil('Halden', 'a line');
  await kestrel.smallerFile('smaller');
  await minutes(130);
  assert.deepEqual([smaller(), originals()], [sums(HALL), sums(DOOR)]);
});

for (const how of ['about', 'shut'] as const) {
  test(`while nobody knows what a record names, no picture of its area is made smaller, the log says so once, and it is looked at again: ${how}`, async () => {
    const { kestrel, minutes, smaller, originals } = await open(plan('hall', HALL), { word: undefined });
    await kestrel.spoil('Halden', how);
    await kestrel.smallerFile('smaller');
    await minutes(190);
    assert.deepEqual([smaller(), originals(), kestrel.log.filter((line) => line.startsWith('pictures of one area')).length], [[], sums(HALL), 1]);
    await kestrel.spoil('Halden', 'mended');
    await minutes(70);
    assert.deepEqual([smaller(), originals()], [sums(HALL), []]);
  });
}

test('the rest after a picture holds, also when something comes in during it', async () => {
  const { does, minutes, smaller, kestrel } = await open([...plan('hall', HALL), ...plan('door', DOOR)], { slow: true });
  await minutes(30);
  await kestrel.pictures({});
  // The first one took some minutes, and the rest after it takes as long.
  for (let second = 0; second < 5 && !smaller().length; second++) await minutes(1 / 60);
  await does(['says', 'one', 'late', 'The audit of the dock.']);
  await minutes(3);
  assert.deepEqual([kestrel.held('Halden').some(({ id }) => id.endsWith('/late')), smaller().length], [true, 1]);
  await minutes(40);
  assert.equal(smaller().length, 2);
});

for (const lies of [true, false]) {
  test(`a picture that was made smaller before the night is held so by it, the computer lets go of its original, and when the person then gives the same one ${lies ? 'it comes in again from where it still lies' : 'and it lies nowhere, the answer says that it is gone'}`, async () => {
    const { world, kestrel, does, minutes, smaller, originals, read } = await open(plan('hall', HALL));
    const t3 = kestrel.taker as (does: string) => Promise<void>;
    await minutes(60);
    assert.deepEqual([smaller(), originals()], [sums(HALL), []]);
    await t3('kill');
    await world.pass(26 * HOUR);
    await t3('start');
    await minutes(3);
    assert.deepEqual(kestrel.copiedSmaller('Halden'), sums(HALL));
    const its = () => (kestrel.takers.copies() as { source: string; kept: number; read: number }[]).filter(({ source }) => source === 'file').map(({ kept, read }) => kept === read);
    assert.deepEqual(its(), [true]);
    await does(['file', '/work/returns/hall.png'], ...lies ? [mine(HALL)] : [], gives(HALL));
    await minutes(5);
    assert.deepEqual([originals(), smaller()], lies ? [sums(HALL), []] : [[], sums(HALL)]);
    assert.deepEqual((await read('gives')).filter((line) => line.includes('gone')).length, lies ? 0 : 1);
    assert.equal(kestrel.takers.note().waits, 0);
  });
}

for (const word of [undefined, 'smaller']) {
  test(`a file that is only set apart after a night is no loss, and the next night counts: ${word ?? 'whole'}`, async () => {
    const { world, kestrel, minutes, opens } = await open(plan('hall', HALL), { word });
    await minutes(60);
    const first = kestrel.copy('Halden')!.at;
    await kestrel.setsApart('Halden', sumOf(HALL));
    await world.pass(24 * HOUR);
    const state = (await opens('open', YES)).shown.join('\n');
    assert.ok(kestrel.copy('Halden')!.at > first && !state.includes('lacks'), state);
  });
}
