import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { copiesOn } from '../../../../sim/ports/store/copies/night-copy.ts';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { vectorsOn } from '../../../../sim/ports/store/search/vectors.ts';
import { copiesIn } from '../../../../src/store/copies/adapters/night-copy/folder.ts';
import { totalOf, type Kept, type Lost, type Night } from '../../../../src/store/copies/domain/night.ts';
import type { NightCopy } from '../../../../src/store/copies/offers.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import { lookThrough } from '../../../../src/store/records/adapters/records/look.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import type { Files, Piece, Records } from '../../../../src/store/records/offers.ts';
import { NUMBERS } from '../../../../src/store/search/domain/entry.ts';
import { vectorsIn } from '../../../../src/store/search/adapters/vectors/files.ts';
import type { Vectors } from '../../../../src/store/search/offers.ts';

type Side = { copy: NightCopy; records: Records; files: Files; /** This attachment stands smaller from here on. */ made(files: Files, area: string, text: string): Promise<unknown>; vectors(area: string): Vectors; /** A writer's start on the same disk. */ again(): NightCopy; /** What was packed is no longer what was written. */ spoil(area: string): void; /** The records of an area cannot be opened. */ shuts(area: string): void; loseFolder(): void };
const A1 = 'a1a1a1a1a1a1';
const A2 = 'a2a2a2a2a2a2';
const AT = '2026-12-16T02:10:00.000Z';
const NEXT = '2026-12-24T02:10:00.000Z';
/** Of a week, and a place of a thing that was said in it. */
const [MONDAY, PLACE] = ['2026-12-14', Date.parse('2026-12-15') / (24 * 60 * 60_000) * NUMBERS + 1];
const piece = (id: string, more: Partial<Piece> = {}): Piece => ({ source: 'claude-code', place: 'returns', id, version: '1', computer: 'kestrel', said: '2026-12-15T08:30:00.000Z', came: '2026-12-15T08:30:00.000Z', text: `After the audit, ${id}.`, sum: `sum of ${id}`, ...more });
const LESS = '18 January.';
const attached = async (files: Files, area: string, text: string) => {
  const bytes = Buffer.from(text);
  await files.put(area, { sum: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, from: 0, bytes });
};

/** A whole night, one step after the other. */
async function night(copy: NightCopy, at = AT): Promise<Night> {
  const files = await copy.begin();
  if (typeof files === 'string') throw new Error(files);
  for (let more = await copy.more(); more !== 'done'; more = await copy.more()) {
    if (typeof more === 'string') throw new Error(more);
    files.push(...more.filter((one) => 'sum' in one));
  }
  const made = await copy.end({ at, files });
  if (typeof made === 'string') throw new Error(made);
  return made;
}
const inOrder = (files: Kept[]) => totalOf(files).map(({ area, computer = '', month = '', things }) => [area, computer, month, things].join(' ')).toSorted();

function contract(side: string, make: () => Side) {
  test(`${side} copies: a night holds each area and what is apart in it, with what each computer brought in each month, and counts once it was taken`, async () => {
    const { copy, records, files, again } = make();
    for (const id of ['one', 'two']) await records.add(A1, piece(id));
    await records.add(A1, piece('old', { said: '2026-11-03T08:00:00.000Z', computer: 'mill' }));
    await records.add(`${A1}/apart`, piece('apart'));
    await records.add(A2, piece('else'));
    await attached(files, A1, 'The scanners land on 18 January.');
    assert.deepEqual([await copy.last(), await copy.other()], [undefined, undefined]);
    const made = await night(copy);
    assert.deepEqual(inOrder(made.files), [`${A1}   1`, `${A1} kestrel 2026-12 2`, `${A1} mill 2026-11 1`, `${A1}/apart kestrel 2026-12 1`, `${A2} kestrel 2026-12 1`]);
    const paths = made.files.map(({ path }) => path);
    assert.deepEqual([paths[0], paths.at(-1), paths.findIndex((path) => path.includes('/apart/')) > paths.findLastIndex((path) => path.startsWith('areas/') && !path.includes('/apart/'))], ['state.sqlite', 'orders.sqlite', true]);
    assert.deepEqual([await copy.last(), (await copy.other())?.at, await copy.stands()], [undefined, AT, undefined]);
    assert.equal(await copy.take(), undefined);
    assert.equal(await copy.stands(), AT);
    assert.deepEqual([(await again().last())?.at, await again().other()], [AT, undefined]);
  });
  test(`${side} copies: what an older archive handed over is in none, for that one still has it`, async () => {
    const { copy, records, files } = make();
    await records.add(A1, piece('one'));
    const before = await copy.needs();
    for (const area of [`${A1}/older`, `${A1}/older/apart`]) {
      await records.add(area, piece('old'));
      await attached(files, area, 'The crates stand on the quay.');
    }
    const needs = await copy.needs();
    assert.deepEqual([inOrder((await night(copy)).files), needs], [[`${A1} kestrel 2026-12 1`], before]);
  });
  test(`${side} copies: the numbers for the search by meaning come along each night, ahead of the records whose things they name`, async () => {
    const { copy, records, vectors } = make();
    await records.add(A1, piece('one'));
    await vectors(A1).put(MONDAY, [], [{ place: PLACE, sums: ['one'] }], AT);
    const needs = await copy.needs() as number;
    for (const at of [AT, NEXT]) {
      const paths = (await night(copy, at)).files.map(({ path }) => path).filter((path) => path.startsWith('areas/'));
      assert.deepEqual(paths, [`areas/${A1}/vectors/${MONDAY}.sqlite`, `areas/${A1}/records/${MONDAY}.1.sqlite`]);
      await copy.take();
    }
    assert.ok(await copy.needs() as number < needs);
  });
  test(`${side} copies: one that was begun, or not taken, leaves the last one, and goes when the next begins`, async () => {
    const { copy, records } = make();
    await records.add(A1, piece('one'));
    await night(copy);
    await copy.take();
    await copy.begin();
    await copy.more();
    assert.deepEqual([(await copy.last())?.at, await copy.other()], [AT, undefined]);
    await night(copy, NEXT);
    assert.deepEqual([(await copy.last())?.at, (await copy.other())?.at], [AT, NEXT]);
    await copy.take();
    assert.deepEqual([(await copy.last())?.at, await copy.other()], [NEXT, undefined]);
  });
  test(`${side} copies: a packed file and one that a thing names lie there once, and the next night has them again`, async () => {
    const { copy, records, files } = make();
    await records.add(A1, piece('one'));
    await attached(files, A1, 'The scanners land on 18 January.');
    while (await records.tidy(NEXT));
    const [first, , second] = [await night(copy), await copy.take(), await night(copy, NEXT)];
    const once = ({ files }: Night) => files.filter((one) => one.once).map(({ path, sum }) => `${path} ${sum}`);
    assert.deepEqual([once(first).length, once(second), inOrder(second.files)], [2, once(first), inOrder(first.files)]);
  });
  test(`${side} copies: a smaller form is in the night under its own checksum and counts as its original did, which the night after it no longer has`, async () => {
    const { copy, files, made } = make();
    const text = 'The scanners land on 18 January.';
    await attached(files, A1, text);
    const first = await night(copy);
    await copy.take();
    await made(files, A1, text);
    assert.ok(await copy.needs() as number > 0);
    const second = await night(copy, NEXT);
    const sums = ({ files }: Night) => files.filter((one) => one.path.includes('/files/')).map(({ path, sum, once }) => [path.split('/').at(-1), sum, once]);
    const [original, own] = [text, LESS].map((one) => createHash('sha256').update(one).digest('hex'));
    assert.deepEqual([sums(first), sums(second), inOrder(second.files)], [[[original, original, true]], [[`${original}.${own}.webp`, own, true]], inOrder(first.files)]);
  });
  test(`${side} copies: of a packed file that is damaged the next night has what the last one had, night after night`, async () => {
    const { copy, records, spoil } = make();
    for (const id of ['one', 'two']) await records.add(A1, piece(id));
    while (await records.tidy(NEXT));
    const first = await night(copy);
    await copy.take();
    spoil(A1);
    for (let n = 0; n < 2; n++) {
      const next = await night(copy, NEXT);
      assert.deepEqual([inOrder(next.files), next.files.filter(({ older }) => older).map(({ records }) => records?.file)], [inOrder(first.files), ['2026-12-14.1']]);
      await copy.take();
    }
  });
  test(`${side} copies: one says which files or things in them could not be read, and what is lost is known after a start`, async () => {
    const lookedAt = async ({ copy }: Side) => {
      const files = await copy.begin() as Night['files'];
      const lost: Lost[] = [];
      let unread = 0;
      for (let more = await copy.more(); Array.isArray(more); more = await copy.more()) {
        for (const one of more) {
          if ('sum' in one) unread += one.unread ?? 0;
          else lost.push(one);
        }
      }
      return { files, lost, unread };
    };
    const [open, packed] = [make(), make()];
    for (const { records } of [open, packed]) for (const id of ['one', 'two']) await records.add(A1, piece(id));
    while (await packed.records.tidy(NEXT));
    for (const { spoil } of [open, packed]) spoil(A1);
    const [ofOpen, ofPacked] = [await lookedAt(open), await lookedAt(packed)];
    assert.deepEqual([ofOpen.unread, ofOpen.lost.length, ofPacked.unread, ofPacked.lost.length], [1, 0, 0, 1]);
    await packed.copy.end({ at: AT, files: ofPacked.files, lost: ofPacked.lost });
    await packed.copy.take();
    assert.deepEqual((await packed.again().last())?.lost?.map(({ records }) => records), [{ area: A1, file: '2026-12-14.1' }]);
  });
  test(`${side} copies: a file that cannot be opened keeps no other one out of the night, which has what the last one had of it, or says that it lacks it`, async () => {
    for (const hasLast of [false, true]) {
      const { copy, records, shuts } = make();
      await records.add(A1, piece('one'));
      await records.add(A2, piece('two'));
      while (await records.tidy(NEXT));
      if (hasLast) {
        await night(copy);
        await copy.take();
      }
      shuts(A1);
      const files = await copy.begin() as (Kept | Lost)[];
      for (let more = await copy.more(); more !== 'done'; more = await copy.more()) files.push(...more as (Kept | Lost)[]);
      const of = (area: string) => files.filter(({ records }) => records?.area === area).map((one) => 'lost' in one ? 'lost' : one.older ? 'older' : 'whole');
      assert.deepEqual([of(A1), of(A2)], [[hasLast ? 'older' : 'lost'], ['whole']]);
    }
  });
  test(`${side} copies: one says how much is still to be copied, and nothing when the last one has it all`, async () => {
    const { copy, records } = make();
    for (const id of ['one', 'two']) await records.add(A1, piece(id));
    await records.add(A2, piece('else'));
    while (await records.tidy(NEXT));
    const all = await copy.needs() as number;
    assert.ok(all > 0);
    await copy.begin();
    assert.ok((await copy.needs() as number) <= all);
    while (await copy.more() !== 'done');
    assert.equal(await copy.needs(), 0);
    await copy.drop();
    assert.equal(await copy.needs(), all);
    await night(copy);
    await copy.take();
    assert.equal(await copy.needs(), 0);
  });
  test(`${side} copies: one that is dropped is gone, also in the middle, and the one that counts is whole`, async () => {
    const { copy, records } = make();
    await records.add(A1, piece('one'));
    const first = await night(copy);
    await copy.take();
    await records.add(A1, piece('two'));
    await night(copy, NEXT);
    await copy.drop();
    assert.deepEqual([await copy.other(), await copy.last()], [undefined, first]);
    await copy.begin();
    await copy.more();
    await copy.drop();
    assert.deepEqual([await copy.other(), await copy.last()], [undefined, first]);
  });
  test(`${side} copies: what the records took out of a file they still count`, async () => {
    const { records } = make();
    const { number, file } = await records.add(A1, piece('one')) as { number: number; file: string };
    await records.add(A1, piece('two'));
    assert.deepEqual(await records.taken(A1, file), []);
    await records.remove(A1, file, [number]);
    await records.remove(A1, file, [number]);
    assert.deepEqual([await records.taken(A1, file), await records.taken(A2, file)], [[{ area: A1, computer: 'kestrel', month: '2026-12', things: 1 }], []]);
  });
  test(`${side} copies: without the folder nothing is copied, and none is made`, async () => {
    const { copy, records, loseFolder } = make();
    await records.add(A1, piece('one'));
    loseFolder();
    assert.deepEqual([await copy.begin(), await copy.last()], ['away', undefined]);
  });
  test(`${side} copies: the one that counts is not said to stand once its folder is gone`, async () => {
    const { copy, records, loseFolder } = make();
    await records.add(A1, piece('one'));
    await night(copy);
    await copy.take();
    assert.equal(await copy.stands(), AT);
    loseFolder();
    assert.equal(await copy.stands(), undefined);
  });
  test(`${side} copies: what became of the last one is known after a start`, async () => {
    const { copy, again } = make();
    assert.deepEqual(await copy.noted(), {});
    await copy.note({ tried: { at: AT, how: 'begun' } });
    await copy.note({ held: { at: AT, counts: [{ area: A1, things: 2 }] } });
    await copy.note({ tried: { at: AT, how: 'good' } });
    assert.deepEqual(await again().noted(), { tried: { at: AT, how: 'good' }, held: { at: AT, counts: [{ area: A1, things: 2 }] } });
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  const copy = copiesOn(disk);
  const made = async (files: Files, area: string, text: string) => {
    const sum = createHash('sha256').update(text).digest('hex');
    (disk.halves ??= new Map()).set(`${area} ${sum}`, { sum: createHash('sha256').update(LESS).digest('hex'), bytes: Buffer.from(LESS) });
    await files.swap(area, sum);
  };
  return { copy, made, records: recordsOn(disk), files: filesOn(disk), vectors: (area) => vectorsOn(disk, area), again: () => copiesOn(disk), spoil: (area) => { disk.areas.get(area)![0]!.damaged = 'a line'; }, shuts: (area) => { disk.areas.get(area)![0]!.damaged = 'shut'; }, loseFolder: () => { disk.copies!.away = true; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'copies-'));
let held = 0;
/** By which this file is told from any other that ever stands in its place. A deleted file's number may go to the next new one, so a second name keeps the file. */
const numberOf = (path: string) => {
  linkSync(path, join(scratch, `held ${held++}`));
  return statSync(path).ino;
};
const opened: { close(): void }[] = [];
after(() => {
  for (const one of opened) one.close();
  rmSync(scratch, { recursive: true, force: true });
});
function real() {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const place = join(folder, 'copies');
  mkdirSync(place);
  writeFileSync(join(folder, 'key.pem'), 'a key');
  const records = recordsIn(folder);
  const orders = new DatabaseSync(join(folder, 'orders.sqlite'));
  orders.exec("pragma journal_mode = wal; create table keys (name text); insert into keys values ('kestrel')");
  const open = () => {
    const copy = copiesIn(folder, place, lookThrough);
    opened.push(copy);
    return copy;
  };
  opened.push(records, orders);
  const recordsAt = (area: string) => join(folder, 'areas', area, 'records');
  return {
    folder, place, copy: open(), records, made: async (files: Files, area: string, text: string) => {
      const sum = createHash('sha256').update(text).digest('hex');
      writeFileSync(join(folder, 'areas', area, 'files', `${sum}.new`), LESS);
      await files.swap(area, sum);
    }, files: attachmentsIn(folder), vectors: (area: string) => vectorsIn(join(folder, 'areas', area)), again: open,
    spoil: (area: string) => {
      const path = join(recordsAt(area), readdirSync(recordsAt(area)).find((name) => name.endsWith('.sqlite'))!);
      const file = new DatabaseSync(path);
      file.exec("update pieces set about = replace(about, 'returns', 'rexurns') where number = 1");
      file.close();
    },
    shuts: (area: string) => {
      for (const path of readdirSync(recordsAt(area)).map((name) => join(recordsAt(area), name))) {
        // One that looks as it did when it was copied is not read again.
        utimesSync(path, 0, 0);
        chmodSync(path, 0);
      }
    },
    loseFolder: () => rmSync(place, { recursive: true }),
  };
}
contract('real', real);

const taken = (place: string) => join(place, readdirSync(place).find((name) => /^\d/.test(name))!);

test('real copies: the files are there with what stood only in a journal, each closed one is one file with its link, and what nothing names goes', async () => {
  const { copy, records, files, place } = real();
  for (const id of ['one', 'two']) await records.add(A1, piece(id));
  await attached(files, A1, 'The scanners land on 18 January.');
  await night(copy);
  await copy.take();
  const at = taken(place);
  const rows = (path: string, ask: string) => {
    const file = new DatabaseSync(join(at, path), { readOnly: true });
    const all = file.prepare(ask).all().map((row) => ({ ...row }));
    file.close();
    return all;
  };
  // Before anything here opens a file and lays a journal beside it.
  assert.deepEqual(readdirSync(join(at, `areas/${A1}/records`)), ['2026-12-14.1.sqlite']);
  assert.deepEqual([rows('orders.sqlite', 'select name from keys'), rows('state.sqlite', 'select upto from numbers'), readFileSync(join(at, 'key.pem'), 'utf8')], [[{ name: 'kestrel' }], [{ upto: 1000 }], 'a key']);
  assert.deepEqual(rows(`areas/${A1}/records/2026-12-14.1.sqlite`, 'select number from pieces'), [{ number: 1 }, { number: 2 }]);
  const [sum] = readdirSync(join(place, 'closed'));
  assert.equal(statSync(join(at, `areas/${A1}/files`, sum!)).ino, statSync(join(place, 'closed', sum!)).ino);
  while (await records.tidy(NEXT));
  await night(copy, NEXT);
  await copy.take();
  assert.deepEqual([readdirSync(place).length, readdirSync(join(place, 'closed')).length], [2, 2]);
  const before = readdirSync(join(place, 'closed'));
  await records.remove(A1, '2026-12-14.1', [1]);
  await night(copy, NEXT);
  await copy.take();
  // The file that still held it is gone, and the one without it is there.
  assert.deepEqual([readdirSync(join(place, 'closed')).length, readdirSync(join(place, 'closed')).filter((name) => before.includes(name))], [2, [sum]]);
});

test('real copies: a file that a thing names and that cannot be opened is lost alone', async () => {
  const { copy, records, files, folder } = real();
  await records.add(A1, piece('one'));
  for (const text of ['The scanners land on 18 January.', 'They land in two crates.']) await attached(files, A1, text);
  const at = join(folder, 'areas', A1, 'files');
  const [shut = '', other = ''] = readdirSync(at);
  chmodSync(join(at, shut), 0);
  const all = await copy.begin() as (Kept | Lost)[];
  for (let more = await copy.more(); more !== 'done'; more = await copy.more()) all.push(...more as (Kept | Lost)[]);
  assert.deepEqual(all.filter(({ path }) => path.includes('/files/')).map((one) => [one.path.split('/').at(-1), 'lost' in one]), [[shut, true], [other, false]]);
});

test('real copies: the bytes of the files that things name end a step too', async () => {
  const { copy, folder } = real();
  mkdirSync(join(folder, 'areas', A1, 'files'), { recursive: true });
  // Three of 40 million bytes, and a step ends after 64 MB. They hold nothing, so they take no room.
  const sums = [];
  for (const letter of ['a', 'b', 'c']) {
    const half = join(folder, letter);
    writeFileSync(half, letter);
    truncateSync(half, 40_000_000);
    const sum = createHash('sha256').update(readFileSync(half)).digest('hex');
    renameSync(half, join(folder, 'areas', A1, 'files', sum));
    sums.push(sum);
  }
  await copy.begin();
  assert.deepEqual([(await copy.more() as Kept[]).length, (await copy.more() as Kept[]).length, await copy.more()], [2, 1, 'done']);
});

test('real copies: a packed file is copied once, and a new night does not read or write it again', async () => {
  const { copy, records, place } = real();
  await records.add(A1, piece('one'));
  while (await records.tidy(NEXT));
  await night(copy);
  await copy.take();
  const of = () => readdirSync(join(place, 'closed')).map((name) => numberOf(join(place, 'closed', name)));
  const before = of();
  await night(copy, NEXT);
  await copy.take();
  assert.deepEqual([before.length, of()], [1, before]);
});

test('real copies: numbers in which nothing changed lie there once, and what is counted since is in the next night', async () => {
  const { copy, vectors, place } = real();
  await vectors(A1).put(MONDAY, [], [{ place: PLACE, sums: ['one'] }], AT);
  const lies = async (at: string) => {
    await night(copy, at);
    await copy.take();
    const folder = join(taken(place), `areas/${A1}`);
    return { file: numberOf(join(folder, `vectors/${MONDAY}.sqlite`)), waits: (await vectorsIn(folder).waiting(9)).length };
  };
  const [first, second] = [await lies(AT), await lies(NEXT)];
  await vectors(A1).keep([{ sum: 'one' }]);
  const third = await lies('2026-12-25T02:10:00.000Z');
  assert.deepEqual([second.file === first.file, third.file === first.file, first.waits, third.waits], [true, false, 1, 0]);
});

test('real copies: one byte changed in the listing, or a listing that is cut off, and it does not count', async () => {
  for (const spoil of [(text: string) => text.replace('kestrel', 'kestral'), (text: string) => text.slice(0, -9)]) {
    const { copy, records, place } = real();
    await records.add(A1, piece('one'));
    await night(copy);
    await copy.take();
    const listing = join(taken(place), 'copy.json');
    const text = readFileSync(listing, 'utf8');
    assert.equal(await copy.stands(), AT);
    writeFileSync(listing, spoil(text));
    assert.deepEqual([await copy.stands(), await copy.last()], [undefined, undefined]);
    await night(copy, NEXT);
    assert.deepEqual([await copy.take(), (await copy.last())?.at, existsSync(listing)], [undefined, NEXT, false]);
  }
});

test('real copies: when a smaller form cannot be opened and no night has it, the night takes the original that the one before has', async () => {
  const { folder, copy, files, made } = real();
  const text = 'The scanners land on 18 January.';
  await attached(files, A1, text);
  await night(copy);
  await copy.take();
  await made(files, A1, text);
  const [name] = readdirSync(join(folder, 'areas', A1, 'files'));
  chmodSync(join(folder, 'areas', A1, 'files', name!), 0);
  const next = await night(copy, NEXT);
  assert.deepEqual(next.files.filter((one) => one.path.includes('/files/')).map(({ path, older }) => [path.split('/').at(-1), older]), [[createHash('sha256').update(text).digest('hex'), true]]);
});
