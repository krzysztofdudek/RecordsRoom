import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, existsSync, copyFileSync, linkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { emptyDisk } from '../../../../sim/ports/store/records/records.ts';
import { vectorsOn } from '../../../../sim/ports/store/search/vectors.ts';
import { vectorsIn } from '../../../../src/store/search/adapters/vectors/files.ts';
import { bytesOf, LENGTH, sumOf, weekOf } from '../../../../src/store/search/domain/meaning.ts';
import { NUMBERS } from '../../../../src/store/search/domain/entry.ts';
import type { Vectors } from '../../../../src/store/search/ports/vectors.ts';

/** `open` is another program on the same disk. `spoil`: nobody can read this week any more. `copies`: the copy of the night has this week as it is now. */
type Side = { open(): Vectors; spoil(week: string): void; copies(week: string): void };
const DAY = 24 * 60 * 60_000;
/** The how manieth place of this day. */
const at = (day: string, n = 0) => Date.parse(day) / DAY * NUMBERS + n;
const [MON, NEXT, OLD] = ['2026-12-14', '2026-12-21', '2026-11-02'];
const [A, B, C] = [at('2026-12-15', 1), at('2026-12-16', 2), at('2026-12-22', 3)];
const BEFORE = '2026-12-16T08:00:00.000Z';
const NOW = '2026-12-23T09:00:00.000Z';
const ALL = { first: 0, last: Infinity };
const [one, two, three] = ['one', 'two', 'three'].map(sumOf) as [string, string, string];
/** Rows that lie so many steps apart from the first one, up to the length 1. */
const row = (n: number) => Float32Array.from({ length: LENGTH }, (_, at) => (at < n * 16 ? -1 : 1) / Math.sqrt(LENGTH));
const waits = async (vectors: Vectors) => (await vectors.waiting(9)).map(({ place, part }) => [place, part]);
const near = async (vectors: Vectors, range: Parameters<Vectors['nearest']>[1] = ALL, most = 9) => {
  const found = await vectors.nearest(row(0), range, most);
  return typeof found === 'string' ? found : found.map(({ place, part }) => part ? [place, part] : place);
};

function contract(side: string, make: () => Side) {
  test(`${side} vectors: what is put waits with the latest first, each text once, and what is kept is found by whoever opens them`, async () => {
    const { open } = make();
    const vectors = open();
    assert.deepEqual([await vectors.marks(), await waits(vectors), await near(vectors), await vectors.countedAfter(-1)], [{}, [], [], undefined]);
    await vectors.put(MON, [], [{ place: A, sums: [one] }, { place: B, sums: [two, three] }], NOW);
    await vectors.put(NEXT, [], [{ place: C, sums: [one] }, { place: C + 1, sums: [] }], NOW);
    assert.equal(await vectors.waits(), 4);
    assert.deepEqual([await waits(vectors), (await vectors.waiting(1)).map(({ sum }) => sum), await near(vectors)], [[[C, 0], [B, 0], [B, 1]], [one], []]);
    assert.deepEqual([(await vectors.marks())[MON]?.places, (await vectors.marks())[NEXT]?.places, await vectors.placesOf(MON), await vectors.placesOf(OLD)], [2, 2, [A, B], []]);
    await vectors.keep([{ sum: one, numbers: row(2) }, { sum: two, numbers: row(1) }, { sum: three }]);
    const again = open();
    assert.deepEqual([await waits(again), await near(again), await near(again, ALL, 1)], [[], [B, C], [B]], 'of equal texts the latest, and none of one that the model cannot take');
    assert.deepEqual([await again.marks(), await again.countedAfter(-1), await again.countedAfter(B), await again.countedAfter(C)], [await vectors.marks(), { first: A, last: C }, { first: C, last: C }, undefined]);
  });
  test(`${side} vectors: a question goes to the days and the places that it asks for, and tells the parts of a text`, async () => {
    const vectors = make().open();
    await vectors.put(MON, [], [{ place: A, sums: [one, two] }, { place: B, sums: [one] }], NOW);
    await vectors.keep([{ sum: one, numbers: row(1) }, { sum: two, numbers: row(2) }]);
    assert.deepEqual(await near(vectors), [B, [A, 1]]);
    assert.deepEqual(await near(vectors, { first: 0, last: A }), [A, [A, 1]]);
    assert.deepEqual(await near(vectors, { ...ALL, among: new Set([A, C]) }), [A, [A, 1]]);
    assert.deepEqual(await near(vectors, { first: B + 1, last: C }), []);
  });
  test(`${side} vectors: an equal text that comes later has its numbers at once, and one that nobody has any more loses them`, async () => {
    const { open } = make();
    const vectors = open();
    await vectors.put(MON, [], [{ place: A, sums: [one] }, { place: B, sums: [one] }], NOW);
    await vectors.keep([{ sum: one, numbers: row(1) }]);
    await vectors.put(NEXT, [], [{ place: C, sums: [one] }], NOW);
    assert.deepEqual([await waits(vectors), await near(vectors)], [[], [C]]);
    await vectors.put(MON, [A], [], NOW);
    await vectors.put(NEXT, [C], [], NOW);
    assert.deepEqual([await near(vectors), await vectors.placesOf(MON), await vectors.placesOf(NEXT)], [[B], [B], []], 'the other place still has it');
    await vectors.put(MON, [B], [], NOW);
    assert.deepEqual([await vectors.anew(), await vectors.marks(), await near(open())], [undefined, {}, []]);
    await vectors.put(MON, [], [{ place: A, sums: [one] }], NOW);
    assert.deepEqual(await waits(vectors), [[A, 0]], 'nothing of it was left');
  });
  test(`${side} vectors: one that only asks sees what another has put and taken out since it last asked`, async () => {
    const { open } = make();
    const [writer, asker] = [open(), open()];
    await writer.put(MON, [], [{ place: A, sums: [one] }], NOW);
    await writer.keep([{ sum: one, numbers: row(1) }]);
    const asks = async () => [await near(asker), (await asker.marks())[MON]?.places, await asker.countedAfter(-1)];
    assert.deepEqual([await asks(), await asks()], [[[A], 1, { first: A, last: A }], [[A], 1, { first: A, last: A }]]);
    await writer.put(MON, [], [{ place: B, sums: [two] }], NOW);
    await writer.keep([{ sum: two, numbers: row(2) }]);
    assert.deepEqual(await asks(), [[A, B], 2, { first: A, last: B }]);
    await writer.put(MON, [A], [], NOW);
    assert.deepEqual(await asks(), [[B], 1, { first: B, last: B }]);
  });
  test(`${side} vectors: what waits is known by when it came, down to the last one`, async () => {
    const vectors = make().open();
    await vectors.put(MON, [], [{ place: A, sums: [one] }], BEFORE);
    await vectors.put(NEXT, [], [{ place: C, sums: [two] }], NOW);
    const later = '2026-12-24T00:00:00.000Z';
    assert.deepEqual([await vectors.waitsBefore(Infinity, later), await vectors.waitsBefore(C, later), await vectors.waitsBefore(Infinity, NOW), await vectors.waitsBefore(A, later)], [C, A, A, undefined]);
  });
  test(`${side} vectors: a week that is damaged says so to whoever asks, comes back from the copy, and is begun again when that one is damaged too`, async () => {
    const { open, spoil, copies } = make();
    const vectors = open();
    await vectors.put(MON, [], [{ place: A, sums: [one] }], NOW);
    await vectors.put(NEXT, [], [{ place: C, sums: [two] }], NOW);
    await vectors.keep([{ sum: one, numbers: row(1) }, { sum: two, numbers: row(2) }]);
    copies(MON);
    spoil(MON);
    assert.equal(await near(open()), 'failed');
    const writer = open();
    await writer.mend();
    assert.deepEqual(await near(writer), [A, C]);
    spoil(MON);
    assert.equal(await near(open()), 'failed');
    await writer.mend();
    assert.deepEqual([await near(writer), Object.keys(await writer.marks())], [[C], [NEXT]]);
  });
}

const simulated = (): Side => {
  const disk = emptyDisk();
  const weekIn = (week: string) => disk.vectors!.get('a1a1')!.get(week)!;
  return {
    open: () => vectorsOn(disk, 'a1a1'),
    spoil: (week) => { weekIn(week).damaged = true; },
    copies: (week) => { disk.copies = { last: { night: { at: NOW, files: [] }, disk: { ...emptyDisk(), vectors: new Map([['a1a1', new Map([[week, structuredClone(weekIn(week))]])]]) } } }; },
  };
};
const folders: string[] = [];
after(() => { for (const folder of folders) rmSync(folder, { recursive: true }); });
const real = (): Side & { folder: string } => {
  const folder = mkdtempSync(join(tmpdir(), 'vectors-'));
  folders.push(folder);
  const pathOf = (week: string) => join(folder, 'vectors', `${week}.sqlite`);
  const copyOf = (name: string) => join(folder, `copied ${name}`);
  return {
    folder,
    open: () => vectorsIn(folder, (name) => existsSync(copyOf(name)) ? copyOf(name) : undefined),
    spoil: (week) => { writeFileSync(pathOf(week), 'x'.repeat(8192)); },
    copies: (week) => { copyFileSync(pathOf(week), copyOf(`${week}.sqlite`)); },
  };
};
contract('simulated', simulated);
contract('real', real);

const inFiles = (folder: string, week: string) => new DatabaseSync(join(folder, 'vectors', `${week}.sqlite`));
test('real vectors: rows of another file of the model count for nothing, and their texts wait again', async () => {
  const { open, folder } = real();
  const vectors = open();
  await vectors.put(MON, [], [{ place: A, sums: [one] }], NOW);
  await vectors.keep([{ sum: one, numbers: row(1) }]);
  const file = inFiles(folder, MON);
  file.exec("update about set model = 'another'");
  file.close();
  assert.deepEqual([await near(open()), await open().marks()], [[], {}]);
  const later = open();
  assert.deepEqual([await waits(later), await near(later), await later.placesOf(MON)], [[[A, 0]], [], [A]]);
});
test('real vectors: a row that is taken out leaves no byte of itself in the files', async () => {
  const { open, folder } = real();
  const vectors = open();
  const its = Float32Array.from({ length: LENGTH }, (_, n) => Math.sin(n * 7919) / 23);
  await vectors.put(MON, [], [{ place: A, sums: [one] }, { place: B, sums: [two] }], NOW);
  await vectors.keep([{ sum: one, numbers: its }, { sum: two, numbers: row(1) }]);
  const holds = () => { const bytes = readFileSync(join(folder, 'vectors', `${MON}.sqlite`)); return [bytes.includes(Buffer.from(bytesOf(its).subarray(400, 464))), bytes.includes(one)]; };
  assert.deepEqual(holds(), [true, true]);
  const file = () => statSync(join(folder, 'vectors', `${MON}.sqlite`)).ino;
  const first = file();
  // A deleted file's number may go to the next new one, so a second name keeps this one.
  linkSync(join(folder, 'vectors', `${MON}.sqlite`), join(folder, 'held'));
  await vectors.anew();
  assert.equal(file(), first, 'nothing was taken out of it');
  await vectors.put(MON, [A], [], NOW);
  await vectors.anew();
  // SQLite leaves copies of rows behind when it moves them, so only another file has none.
  assert.notEqual(file(), first);
  assert.deepEqual([holds(), await near(vectors), existsSync(join(folder, 'vectors', `${MON}.sqlite-wal`))], [[false, false], [B], false]);
});
test('real vectors: one that a program was at when it ended is as if it had not begun', async () => {
  const { open, folder } = real();
  await open().put(weekOf(A), [], [{ place: A, sums: [one] }], NOW);
  const other = inFiles(folder, MON);
  other.exec('begin immediate; delete from places');
  other.close();
  assert.deepEqual(await open().placesOf(MON), [A]);
});
