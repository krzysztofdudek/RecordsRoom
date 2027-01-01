import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, unlinkSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { zstdCompressSync } from 'node:zlib';
import test, { after } from 'node:test';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { placesOn } from '../../../../sim/ports/store/records/places.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { registerOn } from '../../../../sim/ports/store/records/register.ts';
import { isDamaged, make } from '../../../../src/store/records/adapters/records/file.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import { filesIn as indexFilesIn, FORM, openFile } from '../../../../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../../../../src/store/search/adapters/index/words.ts';
import { wordsInto } from '../../../../src/store/search/adapters/index-writing/words.ts';
import { DAY, NUMBERS, UNITS, unitAt } from '../../../../src/store/search/domain/entry.ts';
import { stemOf } from '../../../../src/store/search/domain/words.ts';
import type { Who } from '../../../../src/both/conversations/offers.ts';
import { catchUp, type Piece } from '../../../../src/store/records/offers.ts';

type Records = ReturnType<typeof recordsIn>;
/** `open` is a writer's start on the same disk. `packed` counts the packed files. */
type Side = { open(full?: number): Records; packed(): number; spoil(how: 'changed' | 'torn' | 'empty' | 'without its table' | 'shut' | 'mended' | 'about' | 'gone' | 'older'): void; loseState(): void; failNote(): void; leaveEmpty(): void; /** The folder of the older archive in the first area is taken away. */ dropOlder(): void };

const A1 = 'a1a1a1a1a1a1';
const A2 = 'a2a2a2a2a2a2';
const WEEK = '2026-12-14';

const piece = (id: string, more: Partial<Piece> = {}): Piece => ({ source: 'claude-code', place: 'returns', id, version: '1', computer: 'kestrel', said: '2026-12-15T08:30:00.000Z', came: '2026-12-15T08:30:00.000Z', text: `After the audit, ${id}.`, sum: `sum of ${id}`, ...more });
const LATER = '2026-12-23T09:00:00.000Z';
/** The pieces of all weeks that can be read, the lowest number first. */
const allIn = async (records: Records, area: string) => (await Promise.all(Object.keys(await records.files(area)).map((file) => records.after(area, file, 0, 99))))
  .flatMap((read) => typeof read === 'string' ? [] : read.pieces).toSorted((a, b) => a.number - b.number);

/** Asked until it has packed a file, or has none to pack. */
async function tidied(records: Records, now: string) {
  let said = await records.tidy(now);
  while (said === 'more') said = await records.tidy(now);
  return said;
}

function contract(side: string, make: () => Side) {
  const on = (name: string, work: (at: Side, open: Side['open']) => Promise<void>) => test(`${side} records: ${name}`, async () => {
    const at = make();
    const opened: Records[] = [];
    try {
      await work(at, (full) => {
        const records = at.open(full);
        const one = { ...records, close: () => { opened.splice(opened.indexOf(one), 1); records.close(); } };
        opened.push(one);
        return one;
      });
    } finally {
      for (const records of [...opened]) records.close();
    }
  });

  on('gives the pieces back as they were, lowest number first, over weeks and areas', async (_at, open) => {
    const records = open();
    const one = piece('one', { names: ['old/1'], holds: { parts: [{ is: 'words', id: 'one' }, { is: 'usage' }], strange: true }, text: 'caf\u00e9 \0 behind a zero \u2028' });
    const two = piece('two', { said: '2026-11-02T10:00:00.000Z' });
    assert.deepEqual([await records.add(A1, one), await records.add(A2, piece('three')), await records.add(A1, two)], [1, 2, 3].map((number) => ({ number, file: number === 3 ? '2026-11-02.1' : `${WEEK}.1` })));
    assert.deepEqual(await allIn(records, A1), [{ ...one, number: 1 }, { ...two, number: 3 }]);
    assert.deepEqual((await records.areas()).toSorted(), [A1, A2]);
  });
  on('it says which number it gave last, also after a start, and none is given twice', async (_at, open) => {
    const records = open();
    assert.equal(await records.last(), 0);
    await records.add(A1, piece('one'));
    const { number } = await records.add(A2, piece('two')) as { number: number };
    assert.equal(await records.last(), number);
    records.close();
    const again = open();
    const last = await again.last();
    const next = await again.add(A1, piece('three')) as { number: number };
    assert.deepEqual([last >= number, next.number > last, await again.last()], [true, true, next.number]);
  });
  on('the folder of an older archive has a mark of its own, which nobody made before and which goes with it', async (at, open) => {
    const chance = seededChance('marks');
    const first = open();
    assert.deepEqual(await first.marks(), []);
    const [one, other] = [await first.mark(A1, chance), await first.mark(A2, chance)];
    assert.deepEqual([one === other, await first.mark(A1, chance), (await first.marks()).toSorted()], [false, one, [one, other].toSorted()]);
    first.close();
    const second = open();
    assert.deepEqual([(await second.marks()).toSorted(), await second.mark(A1, chance)], [[one, other].toSorted(), one]);
    at.dropOlder();
    // Its files are open still, so for this writer nothing changed.
    assert.equal(await second.mark(A1, chance), one);
    second.close();
    const third = open();
    assert.deepEqual(await third.marks(), [other]);
    assert.notEqual(await third.mark(A1, chance), one);
  });
  on('what an older archive brought stands behind all areas, and its largest file is packed once too much lies unpacked, also after a start', async (_at, open) => {
    const [old, apart] = [`${A1}/older`, `${A1}/older/apart`];
    const week = (n: number) => ({ said: `2026-0${n}-02T10:00:00.000Z` });
    const first = open();
    await first.add(old, piece('one', { ...week(3), text: 'x'.repeat(500) }));
    await first.add(apart, piece('two', { ...week(4), text: 'y'.repeat(700) }));
    await first.add(A2, piece('new', { text: 'z'.repeat(9000) }));
    await first.add(A1, piece('new', { text: 'z'.repeat(9000) }));
    const areas = await first.areas();
    assert.deepEqual([areas.slice(0, 2).toSorted(), areas.slice(2)], [[A1, A2], [old, apart]]);
    assert.equal(await first.press(1200), false);
    first.close();
    const records = open();
    await records.hold();
    await records.add(old, piece('three', week(3)));
    const more = [await records.press(1200), await records.press(1200)];
    await records.settle();
    assert.deepEqual(more, [true, false]);
    // The week that is not packed goes on, and the packed one begins its next part.
    assert.deepEqual([await records.add(old, piece('four', week(3))), await records.add(apart, piece('five', week(4)))].map((one) => typeof one === 'string' ? one : one.file), ['2026-03-02.1', '2026-03-30.2']);
    assert.deepEqual([await records.press(0), await records.press(0), await records.press(0)], [true, true, false]);
    assert.deepEqual([(await allIn(records, old)).map(({ id }) => id), (await allIn(records, apart)).map(({ id }) => id)], [['one', 'three', 'four'], ['two', 'five']]);
  });
  on('one file is read behind a number, so many pieces and bytes at a time, and one piece however long it is', async (_at, open) => {
    const records = open();
    for (const id of ['one', 'two', 'three']) await records.add(A1, piece(id));
    await records.add(A1, piece('old', { said: '2026-11-02T10:00:00.000Z' }));
    const read = async (...how: [number, number, number?]) => (await records.after(A1, `${WEEK}.1`, ...how) as { pieces: Piece[] }).pieces.map((one) => one.id);
    assert.deepEqual([await read(0, 9), await read(1, 9), await read(0, 1), await read(0, 9, 1), await read(0, 9, 22), await read(3, 9)], [['one', 'two', 'three'], ['two', 'three'], ['one'], ['one'], ['one', 'two'], []]);
    assert.deepEqual([await records.numberAfter(A1, `${WEEK}.1`, 1), await records.numberAfter(A1, `${WEEK}.1`, 3), await records.numberAfter(A1, 'none.1', 0)], [2, undefined, undefined]);
    assert.equal(await records.after(A1, 'none.1', 0, 9), 'gone');
  });
  on('a writer that starts again has all of it, and goes on with the next thousand', async (_at, open) => {
    const first = open();
    await first.add(A1, piece('one'));
    first.close();
    const again = open();
    assert.deepEqual(await again.add(A1, piece('two')), { number: 1001, file: `${WEEK}.1` });
    assert.deepEqual((await allIn(again, A1)).map((all) => [all.number, all.id]), [[1, 'one'], [1001, 'two']]);
  });
  on('a second writer is refused while the first holds it', async (_at, open) => {
    open();
    assert.throws(() => open());
  });
  on('a full file takes no more, and what comes opens the next part', async (at, open) => {
    const records = open(10);
    await records.add(A1, piece('one'));
    await records.add(A1, piece('two'));
    const NOW = '2026-12-15T09:00:00.000Z';
    assert.deepEqual([await tidied(records, NOW), await tidied(records, NOW), await tidied(records, NOW)], [true, true, false]);
    assert.equal(at.packed(), 2);
    await records.add(A1, piece('three'));
    assert.deepEqual((await allIn(records, A1)).map((all) => all.id), ['one', 'two', 'three']);
  });
  on('a week that is over is packed after a quiet day, reads the same, and what comes later opens the next part', async (at, open) => {
    const records = open();
    for (const id of ['one', 'two']) await records.add(A1, piece(id));
    const before = await allIn(records, A1);
    await tidied(records, '2026-12-20T09:00:00.000Z');
    assert.equal(at.packed(), 0, 'the week is not over');
    await tidied(records, LATER);
    assert.equal(at.packed(), 1);
    await records.add(A1, piece('late', { came: LATER }));
    const all = await allIn(records, A1);
    assert.deepEqual(all.slice(0, 2), before);
    assert.deepEqual(all.map((one) => one.id), ['one', 'two', 'late']);
  });
  on('gives the pieces of these numbers, takes them out for good, and what comes later opens the next part', async (_at, open) => {
    const records = open();
    const file = `${WEEK}.1`;
    for (const id of ['one', 'two', 'three', 'four']) await records.add(A1, piece(id));
    const found = async (...numbers: number[]) => (await records.these(A1, file, numbers)).map(({ id }) => id);
    assert.deepEqual([await found(2), await found(3, 2), await found(9), await records.these(A1, 'none.1', [2])], [['two'], ['two', 'three'], [], []]);
    assert.equal(await records.remove(A1, file, [2, 9]), true);
    assert.equal(await records.remove(A1, 'none.1', [2]), true);
    assert.deepEqual([await found(2), (await records.add(A1, piece('five'))).valueOf()], [[], { number: 5, file: `${WEEK}.2` }]);
    records.close();
    const again = open();
    assert.deepEqual((await allIn(again, A1)).map(({ id, number }) => [id, number]), [['one', 1], ['three', 3], ['four', 4], ['five', 5]]);
    assert.deepEqual(await again.remove(A1, file, [1]), true);
    assert.deepEqual((await allIn(again, A1)).map(({ id }) => id), ['three', 'four', 'five']);
  });
  on('takes out what still waited, and a file of which everything goes is not named again', async (_at, open) => {
    const records = open();
    await records.hold();
    const { file } = await records.add(A1, piece('one')) as { file: string };
    assert.equal((await records.these(A1, file, [1])).length, 1);
    assert.equal(await records.remove(A1, file, [1]), true);
    await records.settle();
    assert.deepEqual(await allIn(records, A1), []);
    assert.deepEqual(await records.add(A1, piece('two')), { number: 2, file: `${WEEK}.2` });
  });
  on('what is kept apart in an area is one of the areas, also after a start', async (_at, open) => {
    const records = open();
    await records.add(A1, piece('one'));
    await records.add(`${A1}/apart`, piece('two'));
    records.close();
    const again = open();
    assert.deepEqual([(await again.areas()).toSorted(), (await allIn(again, A1)).length, (await allIn(again, `${A1}/apart`)).map(({ id }) => id)], [[A1, `${A1}/apart`], 1, ['two']]);
  });
  on('a quiet day closes a week also before it is packed', async (at, open) => {
    const records = open();
    await records.add(A1, piece('one'));
    await records.add(A1, piece('late', { came: LATER }));
    await tidied(records, LATER);
    assert.equal(at.packed(), 1, 'the first part, and the second still takes in');
  });
  on('the last one that came says how long a file was quiet, also when the clock was set back', async (at, open) => {
    const records = open();
    await records.add(A1, piece('one', { came: LATER }));
    await records.add(A1, piece('two', { came: '2026-12-20T09:00:00.000Z' }));
    records.close();
    await tidied(open(), '2026-12-23T10:00:00.000Z');
    assert.equal(at.packed(), 1);
  });
  on('tells what came in without the words, so many at a time, and how far each file is', async (_at, open) => {
    const HOLDS = { parts: [{ is: 'command' as const, id: 'c1' }] };
    const records = open();
    for (const id of ['one', 'two', 'three']) await records.add(A1, piece(id, { key: `ha-${id}`, within: 'ha-returns', ...id === 'two' ? { said: '2026-11-02T10:00:00.000Z', holds: HOLDS } : id === 'one' ? { names: ['old/1'] } : {} }));
    const noted = (id: string, number: number, file: string) => ({ source: 'claude-code', place: 'returns', id, version: '1', computer: 'kestrel', names: id === 'one' ? ['old/1'] : undefined, sum: `sum of ${id}`, key: `ha-${id}`, within: 'ha-returns', came: '2026-12-15T08:30:00.000Z', ...id === 'two' ? { holds: HOLDS } : {}, number, file });
    assert.deepEqual(await records.notedAfter(A1, 0, 2), [noted('one', 1, `${WEEK}.1`), noted('two', 2, '2026-11-02.1')]);
    assert.deepEqual(await records.notedAfter(A1, 2, 2), [noted('three', 3, `${WEEK}.1`)]);
    assert.deepEqual([await records.files(A1), await records.files(A2)], [{ [`${WEEK}.1`]: 3, '2026-11-02.1': 2 }, {}]);
  });
  on('a text with half a character in it is refused, and never changed', async (_at, open) => {
    const records = open();
    assert.equal(await records.add(A1, piece('half', { text: 'After \ud83d the audit' })), 'unreadable');
    await records.add(A1, piece('whole', { text: 'After \ud83d\ude80 the audit' }));
    assert.deepEqual((await allIn(records, A1)).map((all) => [all.number, all.text]), [[1, 'After \ud83d\ude80 the audit']]);
  });
  on('pieces that are held are seen by this writer, and stand once they are settled', async (_at, open) => {
    const first = open(30);
    await first.hold();
    for (const id of ['one', 'two', 'three']) await first.add(A1, piece(id));
    await first.add(A2, piece('four'));
    await first.settle();
    first.close();
    const again = open();
    assert.deepEqual([await allIn(again, A1), await allIn(again, A2)].map((all) => all.map((one) => [one.number, one.id])), [[[1, 'one'], [2, 'two'], [3, 'three']], [[4, 'four']]]);
    assert.deepEqual(Object.keys(await again.files(A1)).toSorted(), [`${WEEK}.1`, `${WEEK}.2`], 'the first part was full');
    await again.add(A1, piece('five'));
    again.close();
    assert.equal((await allIn(open(), A1)).at(-1)!.id, 'five', 'and nothing is held any more');
  });
  on('a stop before they are settled leaves a beginning of what came, whatever file each went into', async (_at, open) => {
    const old = { said: '2026-11-02T10:00:00.000Z' };
    const all = [piece('one'), piece('two', old), piece('three'), piece('four', old), piece('five')];
    for (let count = 1; count <= all.length; count++) {
      const area = `a${count}`.repeat(6);
      const first = open();
      await first.hold();
      for (const one of all.slice(0, count)) await first.add(area, one);
      first.close();
      const again = open();
      const left = (await allIn(again, area)).map(({ id }) => id);
      assert.deepEqual(left, all.slice(0, left.length).map(({ id }) => id));
      assert.ok(left.length < count, 'the last one waited');
      again.close();
    }
  });
  on('a number that could not be noted leaves an archive that starts again', async (at, open) => {
    const first = open();
    at.failNote();
    await assert.rejects(async () => first.add(A1, piece('one')));
    first.close();
    const again = open();
    await again.add(A1, piece('one'));
    assert.deepEqual((await allIn(again, A1)).map((all) => all.id), ['one']);
  });
  on('a file in which nothing stands takes in the next piece, however old its week is', async (at, open) => {
    const records = open();
    await records.add(A2, piece('other'));
    at.leaveEmpty();
    assert.equal(await tidied(records, '2026-12-15T09:00:00.000Z'), false);
    assert.deepEqual(await records.add(A1, piece('one', { came: LATER })), { number: 2, file: `${WEEK}.1` });
  });
  for (const how of ['gone', 'older'] as const) {
    on(`a week that is ${how} while a writer runs is not made again under its name`, async (at, open) => {
      const first = open();
      await first.add(A1, piece('one'));
      await first.add(A1, piece('two'));
      first.close();
      const again = open();
      at.spoil(how);
      assert.deepEqual(await again.add(A1, piece('three')), { number: 1001, file: `${WEEK}.2` });
      again.close();
      assert.deepEqual(await open().files(A1), { ...how === 'older' ? { [`${WEEK}.1`]: 1 } : {}, [`${WEEK}.2`]: 1001 });
    });
  }
  on('a file that was noted, and is gone or holds less, takes nothing in, and its name is not given again', async (_at, open) => {
    const first = open();
    await first.add(A1, piece('one'));
    first.close();
    const records = open();
    await records.expect(A1, { [`${WEEK}.1`]: 7, '2026-11-02.3': 5 });
    assert.deepEqual(await records.add(A1, piece('two')), { number: 1001, file: `${WEEK}.2` });
    assert.deepEqual(await records.add(A1, piece('three', { said: '2026-11-02T10:00:00.000Z' })), { number: 1002, file: '2026-11-02.4' });
  });
  for (const how of ['gone', 'older'] as const) {
    on(`the same for a week that this writer wrote, closed when others came, and that is ${how} since`, async (at, open) => {
      const records = open();
      for (const id of ['one', 'two']) await records.add(A1, piece(id));
      for (let week = 1; week <= 32; week++) await records.add(A2, piece(`${week}`, { said: new Date(Date.parse(WEEK) - week * 7 * 24 * 60 * 60_000).toISOString() }));
      at.spoil(how);
      assert.deepEqual(await records.add(A1, piece('three')), { number: 35, file: `${WEEK}.2` });
    });
  }
  for (const how of ['changed', 'torn', 'empty', 'shut'] as const) {
    on(`a file that is ${how} is named to whoever reads, and holds up nothing else`, async (at, open) => {
      const first = open();
      await first.add(A1, piece('one', { text: 'x'.repeat(100_000) }));
      await first.add(A2, piece('two'));
      first.close();
      at.spoil(how);
      const again = open();
      const read = how === 'changed' ? { pieces: [], unread: [1] } : how === 'shut' ? 'shut' : 'damaged';
      assert.deepEqual(await again.after(A1, `${WEEK}.1`, 0, 9), read);
      assert.deepEqual(await again.files(A1), how === 'changed' ? { [`${WEEK}.1`]: 1 } : how === 'shut' ? { [`${WEEK}.1`]: Infinity } : {});
      assert.deepEqual([await tidied(again, LATER), await tidied(again, LATER), at.packed()], [true, false, 1]);
      assert.deepEqual(await again.add(A1, piece('three', { came: LATER })), { number: 1001, file: `${WEEK}.2` });
      assert.deepEqual((await again.notedAfter(A1, 0, 9)).map((all) => all.id), ['three']);
      assert.deepEqual(await again.after(A1, `${WEEK}.1`, 0, 9), how === 'shut' ? 'shut' : 'damaged');
      assert.equal(await again.numberAfter(A1, `${WEEK}.1`, 0), undefined);
    });
  }
  on('of a damaged line it still says what that names, and nothing once that is damaged too', async (at, open) => {
    const sum = 'b'.repeat(64);
    const first = open();
    await first.add(A1, piece('one', { files: [{ of: 'viewedImagePath', sum, size: 7 }, { of: 'path', not: 'gone' }] }));
    await first.add(A1, piece('two'));
    assert.deepEqual([await first.namedBy(A1, `${WEEK}.1`, [1, 2]), await first.namedBy(A1, '2026-11-02.1', [1])], [[sum], undefined]);
    first.close();
    at.spoil('about');
    const again = open();
    assert.deepEqual([await again.namedBy(A1, `${WEEK}.1`, [1]), await again.namedBy(A1, `${WEEK}.1`, [2])], [[sum], undefined]);
  });
  on('a file that could not be opened is read once it can be, when it is looked at again', async (at, open) => {
    const first = open();
    await first.add(A1, piece('one'));
    first.close();
    at.spoil('shut');
    const again = open();
    assert.equal(await again.all(A1), undefined);
    await again.again(A1);
    assert.equal(await again.all(A1), undefined);
    at.spoil('mended');
    await again.again(A1);
    assert.deepEqual(await again.all(A1), { [`${WEEK}.1`]: 1 });
  });
  on('a file that is damaged while a writer holds it takes no more, and the piece goes into the next part', async (at, open) => {
    const records = open();
    await records.add(A1, piece('one'));
    at.spoil('without its table');
    assert.deepEqual(await records.add(A1, piece('two')), { number: 2, file: `${WEEK}.2` });
    assert.deepEqual((await records.notedAfter(A1, 0, 9)).map((all) => all.id), ['two']);
  });
  on('a file that is damaged before anything waits in it holds up no delivery', async (at, open) => {
    const records = open();
    await records.add(A1, piece('one'));
    at.spoil('without its table');
    await records.hold();
    for (const id of ['two', 'three']) assert.equal((await records.add(A1, piece(id)) as { file: string }).file, `${WEEK}.2`);
    await records.settle();
    assert.deepEqual((await records.notedAfter(A1, 0, 9)).map((all) => all.id), ['two', 'three']);
  });
  on('records without their state are not taken for new ones', async (at, open) => {
    const first = open();
    await first.add(A1, piece('one'));
    first.close();
    at.loseState();
    assert.throws(() => open(), /records without their state/);
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  const parts = () => [...disk.areas.values()].flat();
  return {
    open: (full) => recordsOn(disk, full),
    packed: () => parts().filter((part) => part.packed).length,
    spoil: (how) => {
      if (how === 'gone') disk.areas.get(A1)!.pop();
      else if (how === 'older') disk.areas.get(A1)!.at(-1)!.pieces.pop();
      else if (how === 'mended') for (const part of disk.areas.get(A1)!) part.damaged = undefined;
      else if (how === 'about') disk.areas.get(A1)!.at(-1)!.damaged = 'about';
      else for (const part of disk.areas.get(A1)!) part.damaged = how === 'changed' ? 'a line' : how === 'shut' ? 'shut' : 'whole';
    },
    dropOlder: () => { delete disk.marks?.[A1]; },
    loseState: () => { disk.noted = 0; },
    failNote: () => { disk.full.note = 1; },
    leaveEmpty: () => { disk.areas.set(A1, [{ week: WEEK, part: 1, packed: false, pieces: [] }]); },
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'records-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const filesIn = (folder: string) => readdirSync(folder).filter((name) => name.endsWith('.sqlite')).map((name) => join(folder, name));
const isPacked = (path: string) => readFileSync(path).includes(Buffer.from([0x28, 0xb5, 0x2f, 0xfd]));
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const week = () => join(folder, `areas/${A1}/records/2026-12-14.1.sqlite`);
  return {
    open: (full) => recordsIn(folder, full),
    packed: () => readdirSync(join(folder, 'areas')).flatMap((area) => filesIn(join(folder, 'areas', area, 'records'))).filter((path) => statSync(path).isFile() && isPacked(path)).length,
    spoil: (how) => {
      if (how === 'torn') truncateSync(week(), Math.floor(statSync(week()).size / 2));
      else if (how === 'empty') truncateSync(week(), 0);
      else if (how === 'gone') for (const more of ['', '-wal', '-shm']) rmSync(`${week()}${more}`, { force: true });
      else if (how === 'about') {
        const file = new DatabaseSync(week());
        file.exec("update pieces set about = '{' where number = (select max(number) from pieces)");
        file.close();
      } else if (how === 'mended') {
        rmSync(week(), { recursive: true });
        renameSync(`${week()}.away`, week());
      } else if (how === 'shut') {
        // SQLite's answer to it is the one to a file without permission, which would open all the same for a test that runs as root.
        renameSync(week(), `${week()}.away`);
        mkdirSync(week());
      } else if (how === 'older') {
        const file = new DatabaseSync(week());
        file.exec('delete from pieces where number = (select max(number) from pieces)');
        file.close();
      } else if (how === 'without its table') {
        const file = new DatabaseSync(week());
        file.exec('drop table pieces');
        file.close();
      }
      else {
        const bytes = readFileSync(week());
        bytes[bytes.indexOf('xxxxxxxxxx') + 5] = 121;
        writeFileSync(week(), bytes);
      }
    },
    failNote: () => {
      const state = new DatabaseSync(join(folder, 'state.sqlite'));
      state.exec('drop table numbers');
      state.close();
    },
    leaveEmpty: () => {
      mkdirSync(dirname(week()), { recursive: true });
      make(week());
    },
    dropOlder: () => rmSync(join(folder, `areas/${A1}/older`), { recursive: true }),
    loseState: () => { for (const name of ['state.sqlite', 'state.sqlite-wal']) rmSync(join(folder, name), { force: true }); },
  };
});

test('real records: what a killed writer left half made is cleared at the next start', async () => {
  const folder = mkdtempSync(join(scratch, 'half-'));
  const first = recordsIn(folder);
  await first.add(A1, piece('one'));
  first.close();
  for (const name of ['2026-12-14.2.sqlite.new', '2026-12-14.1.sqlite.packed', '2026-12-14.1.sqlite.packed.new']) writeFileSync(join(folder, `areas/${A1}/records`, name), 'half');
  const again = recordsIn(folder);
  again.close();
  assert.deepEqual(readdirSync(join(folder, `areas/${A1}/records`)).filter((name) => name.endsWith('.sqlite') || name.includes('half') || name.includes('new') || name.includes('packed')), ['2026-12-14.1.sqlite']);
});

/** Another process, with the records under `recordsIn`. */
const elsewhere = (code: string, cwd: string) => spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', `const { recordsIn } = await import(${JSON.stringify(new URL('../../../../src/store/records/adapters/records/weeks.ts', import.meta.url).href)}); ${code}`], { cwd, encoding: 'utf8', timeout: 10_000 });

/**
 * The form of a week, written out. Once a release has written weeks, they stay in the form they have: whoever changes the
 * form then leaves this as it is, puts the next one beside it, and has both read. Else each old week counts as damaged, and
 * all that is in it comes in twice.
 */
for (const packed of [false, true]) {
  test(`real records: a ${packed ? 'packed' : 'loose'} week in the first form is read, and does not count as lost`, async () => {
    const folder = mkdtempSync(join(scratch, 'form-'));
    const first = recordsIn(folder);
    await first.add(A2, piece('other'));
    first.close();
    const path = join(folder, `areas/${A1}/records/${WEEK}.1.sqlite`);
    mkdirSync(dirname(path), { recursive: true });
    const week = new DatabaseSync(path);
    week.exec('CREATE TABLE pieces (number integer primary key, seal blob not null, about text not null, came text not null, size integer not null, line blob, block integer, at integer) strict');
    week.exec('CREATE TABLE blocks (number integer primary key, bytes blob not null) strict');
    const about = '{"source":"claude-code","place":"returns","id":"one","version":"1","sum":"ab","computer":"kestrel","came":"2026-12-15T08:30:00.000Z","holds":{"parts":[{"is":"words","id":"one"}]}}';
    const line = Buffer.from('After the audit.');
    const seal = createHash('sha256').update(`7 ${about}\n`).update(line).digest();
    week.prepare('insert into pieces values (7, ?, ?, ?, ?, ?, ?, ?)').run(seal, about, '2026-12-15T08:30:00.000Z', line.length, ...packed ? [null, 1, 0] : [line, null, null]);
    if (packed) week.prepare('insert into blocks values (1, ?)').run(zstdCompressSync(line));
    week.close();
    const records = recordsIn(folder);
    try {
      assert.deepEqual(await records.files(A1), { [`${WEEK}.1`]: 7 });
      assert.deepEqual(await allIn(records, A1), [{ ...JSON.parse(about), number: 7, text: 'After the audit.' }]);
      assert.deepEqual((await records.notedAfter(A1, 0, 9)).map((one) => one.sum), ['ab']);
      assert.equal((await records.add(A1, piece('two')) as { file: string }).file, `${WEEK}.${packed ? 2 : 1}`);
    } finally {
      records.close();
    }
  });
}

test('real records: of a packed week with one broken block the rest is read, and the broken part is named', async () => {
  const folder = mkdtempSync(join(scratch, 'block-'));
  const records = recordsIn(folder);
  try {
    // A block takes 16 MB, so the third piece stands in the second.
    for (const id of ['one', 'two', 'three']) await records.add(A1, piece(id, { text: id.repeat(2_000_000) }));
    assert.equal(await tidied(records, LATER), true);
    const week = new DatabaseSync(join(folder, `areas/${A1}/records/${WEEK}.1.sqlite`));
    week.exec("update blocks set bytes = x'00' where number = 1");
    week.close();
    const read = await records.after(A1, `${WEEK}.1`, 0, 9) as { pieces: Piece[]; unread: number[] };
    assert.deepEqual([read.pieces.map((one) => one.id), read.unread], [['three'], [1, 2]]);
  } finally {
    records.close();
  }
});

test('real records: a second start in the same process does not give the lock away', () => {
  const folder = mkdtempSync(join(scratch, 'lock-'));
  const records = recordsIn(folder);
  try {
    assert.throws(() => recordsIn(folder), /locked/);
    assert.match(elsewhere("recordsIn('.')", folder).stderr, /locked/);
  } finally {
    records.close();
  }
  assert.equal(elsewhere("recordsIn('.')", folder).status, 0);
});

test('real records: the archive may be the folder in which the program stands', () => {
  const folder = mkdtempSync(join(scratch, 'here-'));
  const { stdout } = elsewhere(`const records = recordsIn('.'); console.log((await records.add('${A1}', ${JSON.stringify(piece('one'))})).number); records.close();`, folder);
  assert.equal(stdout, '1\n');
});

test('real records: pieces that cannot be read do not end the reading of what came in', async () => {
  const folder = mkdtempSync(join(scratch, 'unread-'));
  const records = recordsIn(folder);
  try {
    const damages = ["'{}'", "json_set(about, '$.names', 7)", "json_set(about, '$.holds', json('{\"parts\":7}'))", "json_set(about, '$.holds', json('{\"parts\":[{\"id\":7}]}'))"];
    for (const id of [...damages, 'whole']) await records.add(A1, piece(id));
    const week = new DatabaseSync(join(folder, `areas/${A1}/records/${WEEK}.1.sqlite`));
    for (const [n, about] of damages.entries()) week.exec(`update pieces set about = ${about} where number = ${n + 1}`);
    week.close();
    assert.deepEqual((await records.notedAfter(A1, 0, 1)).map((one) => one.id), ['whole']);
  } finally {
    records.close();
  }
});

test('real records: no room beside a week stops the writer, and the week is not passed over', async () => {
  const folder = mkdtempSync(join(scratch, 'room-'));
  const records = recordsIn(folder);
  await records.add(A1, piece('one'));
  records.close();
  // A link to nowhere in the place of the file that SQLite makes beside the week.
  const beside = join(folder, `areas/${A1}/records/${WEEK}.1.sqlite-wal`);
  symlinkSync(join(folder, 'no such folder/file'), beside);
  assert.match(elsewhere("recordsIn('.')", folder).stderr, /unable to open/);
  unlinkSync(beside);
  assert.match(elsewhere(`console.log(await recordsIn('.').files('${A1}'))`, folder).stdout, /'2026-12-14.1': 1/);
});

/** To root every file is open, so there a missing permission has to change nothing. */
const ROOT = process.getuid?.() === 0;
for (const [what, more] of [['a week', ''], ['the journal of a week', '-wal'], ['the memory beside a week', '-shm']] as const) {
  // SQLite reads on beside a folder in the place of its memory.
  for (const how of more === '-shm' ? ['has no permission'] : ['has no permission', 'is a folder']) {
    test(`real records: ${what} that ${how} holds up nothing else, and does not count as lost`, async () => {
      const [from, folder] = [mkdtempSync(join(scratch, 'shut-')), mkdtempSync(join(scratch, 'shut-'))];
      const first = recordsIn(from);
      for (const area of [A1, A2]) await first.add(area, piece('one'));
      // While it is open, so that the files beside each week are there, as a killed writer leaves them.
      cpSync(from, folder, { recursive: true });
      first.close();
      const shut = join(folder, `areas/${A1}/records/${WEEK}.1.sqlite${more}`);
      if (how === 'is a folder') {
        rmSync(shut);
        mkdirSync(shut);
      } else chmodSync(shut, 0);
      const records = recordsIn(folder);
      try {
        const opens = ROOT && how === 'has no permission';
        assert.deepEqual(await records.files(A1), { [`${WEEK}.1`]: opens ? 1 : Infinity });
        assert.deepEqual(await records.add(A1, piece('two')), { number: 1001, file: `${WEEK}.${opens ? 1 : 2}` });
        assert.deepEqual(await records.add(A2, piece('two')), { number: 1002, file: `${WEEK}.1` });
      } finally {
        records.close();
      }
    });
  }
}

test('real records: a lock that may only be read lets no two writers in', () => {
  const folder = mkdtempSync(join(scratch, 'read-'));
  recordsIn(folder).close();
  chmodSync(join(folder, 'writer.sqlite'), 0o444);
  if (ROOT) {
    const records = recordsIn(folder);
    assert.match(elsewhere("recordsIn('.')", folder).stderr, /locked/);
    records.close();
  } else assert.throws(() => recordsIn(folder), /permission denied/);
  assert.deepEqual([statSync(join(folder, 'writer.sqlite')).size, existsSync(join(folder, 'writer.sqlite-journal'))], [0, false]);
});

test('real records: a first page that the disk does not give back is damage', () => {
  assert.equal(isDamaged(Object.assign(new Error('disk I/O error'), { errcode: 8458 })), true);
  assert.equal(isDamaged(Object.assign(new Error('database or disk is full'), { errcode: 13 })), false);
});

test('a new file is ready for several readers before it takes the place of the old one', () => {
  const folder = mkdtempSync(join(scratch, 'anew-'));
  const file = openFile(join(folder, 'old.sqlite'));
  file.exec('create table one (n integer) strict');
  // It cannot take this place, so it is left where it was made.
  mkdirSync(join(folder, 'index.sqlite/taken'), { recursive: true });
  assert.throws(() => indexFilesIn(folder).anew(1, file));
  // SQLite keeps there whether a file has a journal beside it. Two readers that open one without at once cannot both give it one.
  assert.deepEqual([...readFileSync(join(folder, 'index.sqlite.new')).subarray(18, 20)], [2, 2]);
});

test('a mistake of the program is no damage of an index, and does not cost it, but a head of another format is', async () => {
  const files = indexFilesIn(mkdtempSync(join(scratch, 'mistake-')));
  const index = wordsInto(() => files, { bytes: (n) => new Uint8Array(n) });
  await index.note('a1', { '2026-12-14.1': { last: 1 } });
  await index.finish('a1');
  const look = (message: string) => wordsIn(files).look(() => { throw Object.assign(new Error(message), { errcode: 1 }); });
  await assert.rejects(look('no such column: colour'), /no such column/);
  assert.equal(files.isReported(FORM), false);
  assert.equal(await look('unsupported file format'), 'failed');
  assert.equal(files.isReported(FORM), true);
});

test('a word in fewer than 25,000 texts is weighed in all of them, and in more only in the latest', async () => {
  const files = indexFilesIn(mkdtempSync(join(scratch, 'common-')));
  const index = wordsInto(() => files, seededChance('common'));
  /** As many texts as an entry can hold, for the texts are counted and not the entries. */
  const entry = (number: number, texts: number, day: string) => ({
    number, source: 'claude-code', place: 'returns', id: `${number}`, version: '1', sum: createHash('sha256').update(`${number}`).digest('hex'), computer: 'kestrel', came: LATER, at: Date.parse(day),
    said: Array.from({ length: texts }, (_, n) => ({ who: 'another person' as const, name: `${n}`, text: 'Order.' })),
  });
  const order = [[{ words: ['order'] }]];
  const look = () => wordsIn(files).look((its) => {
    const { ids, cut } = its.match(order, { about: [] }, 30_000);
    return { cut, isCommon: its.isCommon(order), texts: ids.length, isFirstThere: ids.some((id) => Math.floor(unitAt(id) / UNITS) === 1) };
  });
  await index.add('a1', '2026-12-14.1', 3126, [entry(1, 1, '2026-12-01'), entry(3126, 6, '2026-12-02'), ...Array.from({ length: 3124 }, (_, n) => entry(n + 2, UNITS, '2026-12-02'))], [], 4000);
  await index.finish('a1');
  assert.deepEqual(await look(), { cut: false, isCommon: false, texts: 24_999, isFirstThere: true });
  await index.add('a1', '2026-12-14.1', 3127, [entry(3127, 2, '2026-12-03')], [], 4000);
  await index.finish('a1');
  assert.deepEqual(await look(), { cut: true, isCommon: true, texts: 25_000, isFirstThere: false });
});

test('the places that are listed without a word are those of the word index, also after things were changed and taken out', async () => {
  const files = indexFilesIn(mkdtempSync(join(scratch, 'places-')));
  const index = wordsInto(() => files, seededChance('places'));
  const entry = (number: number, id: string, version: string, day: string) => ({
    number, source: 'claude-code', place: 'returns', id, version, sum: createHash('sha256').update(`${number}`).digest('hex'), computer: 'kestrel', came: LATER, at: Date.parse(day),
    said: [{ who: 'another person' as const, text: `Order ${number}.` }],
  });
  const days = ['2026-11-20T10:00:00.000Z', '2026-12-02T10:00:00.000Z', '2026-12-15T10:00:00.000Z'];
  await index.add('a1', '2026-12-14.1', 30, Array.from({ length: 30 }, (_, n) => entry(n + 1, `${n}`, '1', days[n % 3]!)), [], 100);
  await index.add('a1', '2026-12-14.1', 33, [entry(31, '1', '2', days[2]!), entry(32, '2', '2', days[0]!), entry(33, '3', '2', days[1]!)], [], 100);
  await index.remove('a1', [5, 6, 31], 'dropped');
  await index.finish('a1');
  const file = files.open(FORM);
  const all = file.prepare('select rowid as place from words order by rowid').all().map(({ place }) => place as number);
  files.close(file);
  assert.equal(all.length, 28);
  const found = await wordsIn(files).look((look) => ({ all: look.places({ about: [] }), some: look.places({ about: [], from: Date.parse('2026-12-02T11:00:00.000Z') }) }));
  assert.ok(typeof found !== 'string');
  assert.deepEqual(found.all, all);
  assert.deepEqual(found.some, all.filter((place) => Math.floor(place / NUMBERS) >= Date.parse('2026-12-03') / DAY));
});

test('what the person said is looked for from their own words, and alike whether or not very many texts have what is asked for', async () => {
  const files = indexFilesIn(mkdtempSync(join(scratch, 'around-')));
  const index = wordsInto(() => files, seededChance('around'));
  const entry = (number: number, place: string, who: Who, text: string, hour: number) => ({
    number, source: 'claude-code', place, id: `${number}`, version: '1', sum: createHash('sha256').update(`${number}`).digest('hex'), computer: 'kestrel', came: LATER, at: Date.parse('2026-12-01T00:00:00.000Z') + hour * 60 * 60_000,
    said: [{ who, text }],
  });
  await index.add('a1', '2026-12-14.1', 9, [
    // What came first was said last.
    entry(1, 'till', 'the person, typed', 'Yes.', 40), entry(2, 'till', 'an agent', 'Are refunds paid in cash?', 30),
    entry(3, 'desk', 'an agent', 'Are refunds late?', 10), entry(4, 'desk', 'the person, typed', 'Cash only.', 11), entry(5, 'desk', 'the person, typed', 'Lunch.', 12),
    entry(6, 'floor', 'the person, typed', 'Cash is short.', 50), entry(7, 'floor', 'an agent', 'Cash it is.', 51),
    entry(8, 'plan', 'the person, typed', 'Refunds in cash.', 5), entry(9, 'plan', 'an agent', 'Refunds and cash.', 6),
  ], [], 100);
  await index.finish('a1');
  const queries = ['refunds', 'cash'].map((word) => [[{ words: [stemOf(word)] }]]);
  const lookedAt = async (weighed?: number) => {
    const found = await wordsIn(files, FORM, weighed).look((look) => {
      const { holding, newest, desk } = look.around(queries, new Set<Who>(['an agent']));
      const all = [...newest].map(({ its, before }) => ({ number: its[0]!.number, before: before[0]?.number }));
      const has = ({ number, before }: typeof all[number]) => holding.every((some) => some.has(number) || before !== undefined && some.has(before));
      return { all: all.map(({ number }) => number), having: all.filter(has), desk: [...desk].length };
    });
    assert.ok(typeof found !== 'string');
    return found;
  };
  const having = [{ number: 1, before: 2 }, { number: 4, before: 3 }, { number: 8, before: undefined }];
  assert.deepEqual(await lookedAt(), { all: [1, 4, 8], having, desk: 0 });
  assert.deepEqual(await lookedAt(1), { all: [6, 1, 5, 4, 8], having, desk: 0 });
});

test('real records: a file that the disk did not take whole gets no name', () => {
  const path = join(mkdtempSync(join(scratch, 'short-')), 'week.sqlite');
  // The journal is written from its start again after the first row, so only the file itself grows over the limit.
  const code = `const { make } = await import(${JSON.stringify(new URL('../../../../src/store/records/adapters/records/file.ts', import.meta.url).href)});
    make(${JSON.stringify(path)}, (file) => { for (const size of [5e6, 1e6]) file.prepare('insert into blocks (bytes) values (zeroblob(?))').run(size); });`;
  const { status } = spawnSync('bash', ['-c', 'ulimit -f 5400; exec "$0" "$@"', process.execPath, '--input-type=module', '-e', code]);
  assert.deepEqual([status, existsSync(path)], [1, false]);
});

test('real records: what is no area, and a lock with something in it, do not stop a writer', async () => {
  const folder = mkdtempSync(join(scratch, 'strange-'));
  mkdirSync(join(folder, 'areas'));
  writeFileSync(join(folder, 'areas/.DS_Store'), 'a view of a folder');
  writeFileSync(join(folder, 'writer.sqlite'), 'no database, but long enough to be read as the head of one.'.repeat(400));
  const records = recordsIn(folder);
  try {
    await records.add(A1, piece('one'));
    assert.deepEqual(await records.areas(), [A1]);
  } finally {
    records.close();
  }
});

test('real records: things of many weeks do not leave a file open for each', async () => {
  const records = recordsIn(mkdtempSync(join(scratch, 'many-')));
  const open = () => readdirSync('/dev/fd').length;
  try {
    const before = open();
    for (let week = 0; week < 40; week++) await records.add(A1, piece(`${week}`, { said: new Date(Date.parse(LATER) - (week + 1) * 7 * 24 * 60 * 60_000).toISOString() }));
    assert.ok(open() - before <= 3 * 32, `${open() - before} more are open`);
    assert.equal((await allIn(records, A1)).length, 40);
  } finally {
    records.close();
  }
});

test('the register and the places are made from more pieces than are read at once', async () => {
  const disk = emptyDisk();
  const pieces = Array.from({ length: 20_001 }, (_, at) => ({ ...piece(`${at}`), number: at + 1 }));
  disk.noted = 21_000;
  disk.areas.set(A1, [{ week: WEEK, part: 1, packed: false, pieces }]);
  await catchUp({ records: recordsOn(disk), register: registerOn(disk), places: placesOn(disk), chance: seededChance('keys'), here: 'harbor' });
  assert.deepEqual([disk.registers.get(A1)?.sums.size, disk.registers.get(A1)?.files, disk.places.upTo.get(A1)], [20_001, { [`${WEEK}.1`]: 20_001 }, 20_001]);
});
