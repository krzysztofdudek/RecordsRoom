import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { copiesOn } from '../../../../sim/ports/store/copies/night-copy.ts';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { copiesIn } from '../../../../src/store/copies/adapters/night-copy/folder.ts';
import { totalOf, type Kept, type Night } from '../../../../src/store/copies/domain/night.ts';
import type { NightCopy } from '../../../../src/store/copies/offers.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import { lookThrough } from '../../../../src/store/records/adapters/records/look.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import type { Files, Piece, Records } from '../../../../src/store/records/offers.ts';

type Side = { copy: NightCopy; records: Records; files: Files; /** A writer's start on the same disk. */ again(): NightCopy; /** What was packed is no longer what was written. */ spoil(area: string): void; loseFolder(): void };
const A1 = 'a1a1a1a1a1a1';
const A2 = 'a2a2a2a2a2a2';
const AT = '2026-12-16T02:10:00.000Z';
const NEXT = '2026-12-24T02:10:00.000Z';
const piece = (id: string, more: Partial<Piece> = {}): Piece => ({ source: 'claude-code', place: 'returns', id, version: '1', computer: 'kestrel', said: '2026-12-15T08:30:00.000Z', came: '2026-12-15T08:30:00.000Z', text: `After the audit, ${id}.`, sum: `sum of ${id}`, ...more });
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
    files.push(...more);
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
    assert.deepEqual([await copy.last(), (await copy.other())?.at], [undefined, AT]);
    assert.equal(await copy.take(), undefined);
    assert.deepEqual([(await again().last())?.at, await again().other()], [AT, undefined]);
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
  return { copy, records: recordsOn(disk), files: filesOn(disk), again: () => copiesOn(disk), spoil: (area) => { disk.areas.get(area)![0]!.damaged = 'a line'; }, loseFolder: () => { disk.copies!.away = true; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'copies-'));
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
    folder, place, copy: open(), records, files: attachmentsIn(folder), again: open,
    spoil: (area: string) => {
      const path = join(recordsAt(area), readdirSync(recordsAt(area)).find((name) => name.endsWith('.sqlite'))!);
      const file = new DatabaseSync(path);
      file.exec("update pieces set about = replace(about, 'returns', 'rexurns') where number = 1");
      file.close();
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

test('real copies: a packed file is copied once, and a new night does not read or write it again', async () => {
  const { copy, records, place } = real();
  await records.add(A1, piece('one'));
  while (await records.tidy(NEXT));
  await night(copy);
  await copy.take();
  const of = () => readdirSync(join(place, 'closed')).map((name) => statSync(join(place, 'closed', name)).ino);
  const before = of();
  await night(copy, NEXT);
  await copy.take();
  assert.deepEqual([before.length, of()], [1, before]);
});

test('real copies: one byte changed in the listing, or a listing that is cut off, and it does not count', async () => {
  for (const spoil of [(text: string) => text.replace('kestrel', 'kestral'), (text: string) => text.slice(0, -9)]) {
    const { copy, records, place } = real();
    await records.add(A1, piece('one'));
    await night(copy);
    await copy.take();
    const listing = join(taken(place), 'copy.json');
    const text = readFileSync(listing, 'utf8');
    writeFileSync(listing, spoil(text));
    assert.equal(await copy.last(), undefined);
    await night(copy, NEXT);
    assert.deepEqual([await copy.take(), (await copy.last())?.at, existsSync(listing)], [undefined, NEXT, false]);
  }
});
