import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { copiesOn } from '../../../../sim/ports/store/copies/night-copy.ts';
import { goBackOn, wayBackOn } from '../../../../sim/ports/store/copies/way-back.ts';
import { ordersOn } from '../../../../sim/ports/store/person/orders.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { copiesIn } from '../../../../src/store/copies/adapters/night-copy/folder.ts';
import { goBack, wayBackIn } from '../../../../src/store/copies/adapters/way-back/folder.ts';
import type { Noted, Own } from '../../../../src/store/copies/domain/night.ts';
import type { Night, NightCopy, WayBack } from '../../../../src/store/copies/offers.ts';
import { ordersIn } from '../../../../src/store/person/adapters/orders/file.ts';
import type { Orders } from '../../../../src/store/person/offers.ts';
import { lookThrough } from '../../../../src/store/records/adapters/records/look.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import type { Piece, Records } from '../../../../src/store/records/offers.ts';

type Open = { copy: NightCopy; way: WayBack; records: Records; orders: Orders };
/** `open` is a writer's start on the same disk: what it had open before is closed. */
type Side = { open(): Open; /** A file of the copy that counts is no longer what was written. */ spoil(): void; /** While no program runs, one of the files that the writer cannot start without is no longer what was written, or is gone. */ breaks(what: Own, how: 'damaged' | 'gone' | 'empty'): void; /** The way back alone, as the writer asks it before anything else. */ way(): WayBack };
const A1 = 'a1a1a1a1a1a1';
const AT = '2026-12-16T02:10:00.000Z';
const NOW = '2026-12-16T09:00:00.000Z';
const NOTED: Noted = { tried: { at: AT, how: 'good' }, held: { at: AT, counts: [{ area: A1, things: 1 }] }, back: { to: AT, at: NOW, how: 'done' }, life: 'a second life' };
const piece = (id: string): Piece => ({ source: 'claude-code', place: 'returns', id, version: '1', computer: 'kestrel', said: '2026-12-15T08:30:00.000Z', came: '2026-12-15T08:30:00.000Z', text: `After the audit, ${id}.`, sum: `sum of ${id}` });

async function night(copy: NightCopy) {
  const files = await copy.begin() as Night['files'];
  for (let more = await copy.more(); Array.isArray(more); more = await copy.more()) files.push(...more.filter((one) => 'sum' in one));
  const made = await copy.end({ at: AT, files }) as Night;
  assert.equal(await copy.take(), undefined);
  return made;
}
const lays = async (way: WayBack, made: Night) => {
  assert.equal(await way.begin(made), undefined);
  let said = await way.more();
  while (said === 'more') said = await way.more();
  return said;
};
const idsIn = async ({ records }: Open) => {
  const all = await Promise.all(Object.keys(await records.files(A1)).map((file) => records.after(A1, file, 0, 99)));
  return all.flatMap((read) => typeof read === 'string' ? [read] : read.pieces.map(({ id }) => id));
};

function contract(side: string, make: () => Side) {
  test(`${side} way back: the copy stands in the place of the archive with the next start, and what was noted stands in it`, async () => {
    const { open } = make();
    const first = open();
    await first.records.add(A1, piece('one'));
    const made = await night(first.copy);
    await first.records.add(A1, piece('two'));
    assert.equal(await lays(first.way, made), 'done');
    assert.deepEqual([await idsIn(first), (await first.copy.noted()).life], [['one', 'two'], undefined]);
    assert.equal(await first.way.ready(NOTED), undefined);
    const again = open();
    assert.deepEqual([await idsIn(again), await again.copy.noted(), (await again.copy.last())?.at], [['one'], NOTED, AT]);
    await again.records.add(A1, piece('three'));
    await again.way.drop();
    assert.deepEqual(await idsIn(open()), ['one', 'three']);
  });
  test(`${side} way back: one that was not laid whole changes nothing at the next start`, async () => {
    const { open } = make();
    const first = open();
    await first.records.add(A1, piece('one'));
    const made = await night(first.copy);
    await first.records.add(A1, piece('two'));
    await lays(first.way, made);
    const again = open();
    assert.deepEqual(await idsIn(again), ['one', 'two']);
    await again.way.drop();
    assert.deepEqual(await idsIn(open()), ['one', 'two']);
  });
  test(`${side} way back: a copy with a file that is not what was written is refused`, async () => {
    const { open, spoil } = make();
    const first = open();
    await first.records.add(A1, piece('one'));
    const made = await night(first.copy);
    await first.records.add(A1, piece('two'));
    spoil();
    assert.equal(await lays(first.way, made), 'damaged');
  });
  test(`${side} way back: there is none to a copy that does not count any more`, async () => {
    const { open } = make();
    const { records, copy, way } = open();
    await records.add(A1, piece('one'));
    assert.equal(await way.begin({ ...await night(copy), at: NOW }), 'failed');
  });
  for (const how of ['damaged', 'gone', 'empty'] as const) {
    for (const files of [['state'], ['orders'], ['state', 'orders']] as Own[][]) {
      test(`${side} way back: ${files.join(' and ')} ${how}: only that comes from the night, and what came in stays`, async () => {
        const { open, breaks, way } = make();
        const first = open();
        await first.orders.give('kestrel', 'a key');
        assert.equal(await way().broken(), undefined);
        const again = open();
        await again.records.add(A1, piece('one'));
        await night(again.copy);
        await again.records.add(A1, piece('two'));
        await again.orders.give('mill', 'another key');
        for (const one of files) breaks(one, how);
        const back = way();
        const found = await back.broken();
        assert.deepEqual([found?.files, found?.night?.at], [files, AT]);
        assert.equal(await back.mend(files, found!.night!, NOTED), undefined);
        assert.equal(await way().broken(), undefined);
        const after = open();
        assert.deepEqual([await idsIn(after), await after.copy.noted(), (await after.orders.keys()).map(({ name }) => name)], [['one', 'two'], NOTED, files.includes('orders') ? ['kestrel'] : ['kestrel', 'mill']]);
        // No number is given twice.
        const three = await after.records.add(A1, piece('three')) as { number: number };
        assert.ok(three.number > 2);
      });
    }
  }
  test(`${side} way back: what is broken has no night when none has it whole, or none was made`, async () => {
    const { open, breaks, way } = make();
    const { orders, records } = open();
    await orders.give('kestrel', 'a key');
    await records.add(A1, piece('one'));
    breaks('orders', 'gone');
    assert.deepEqual(await way().broken(), { files: ['orders'] });
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  return {
    breaks: (what) => { disk.broken = [...disk.broken ?? [], what]; },
    way: () => wayBackOn(disk),
    open: () => {
      disk.held = false;
      goBackOn(disk);
      return { copy: copiesOn(disk), way: wayBackOn(disk), records: recordsOn(disk), orders: ordersOn(disk) };
    },
    spoil: () => { disk.copies!.last!.damaged = true; },
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'back-'));
const opened: { close(): void }[] = [];
const shut = () => { for (const one of opened.splice(0)) one.close(); };
after(() => {
  shut();
  rmSync(scratch, { recursive: true, force: true });
});
function real(folder = mkdtempSync(join(scratch, 'archive-'))) {
  const place = join(folder, 'copies');
  mkdirSync(place, { recursive: true });
  return {
    folder,
    open: () => {
      shut();
      goBack(folder);
      const records = recordsIn(folder);
      const copy = copiesIn(folder, place, lookThrough);
      const [orders, way] = [ordersIn(folder), wayBackIn(folder, place)];
      opened.push(records, copy, orders, way);
      return { copy, records, orders, way };
    },
    breaks: (what: Own, how: 'damaged' | 'gone' | 'empty') => {
      shut();
      const path = join(folder, `${what}.sqlite`);
      if (how === 'gone') rmSync(path);
      else writeFileSync(path, how === 'empty' ? '' : Buffer.alloc(8192, 'no database'));
    },
    way: () => {
      shut();
      const way = wayBackIn(folder, place);
      opened.push(way);
      return way;
    },
    spoil: () => {
      const path = join(place, readdirSync(place).find((name) => /^\d/.test(name))!, `areas/${A1}/records/2026-12-14.1.sqlite`);
      const bytes = readFileSync(path);
      bytes[bytes.length - 20]! ^= 1;
      writeFileSync(path, bytes);
    },
  };
}
contract('real', () => real());

test('real way back: a writer that is killed between any two steps leaves the rest to the next one, and what the person ordered stays', async () => {
  const from = real();
  const first = from.open();
  await first.records.add(A1, piece('one'));
  const made = await night(first.copy);
  await first.records.add(A1, piece('two'));
  await lays(first.way, made);
  await first.way.ready(NOTED);
  writeFileSync(join(from.folder, 'key.pem'), 'a key');
  shut();
  writeFileSync(join(from.folder, 'places.sqlite'), 'of the archive before');
  const moves: [string, string][] = [['places.sqlite', 'replaced/places.sqlite'], ['areas', 'replaced/areas'], ['back/areas', 'areas'], ['state.sqlite', 'replaced/state.sqlite'], ['back/state.sqlite', 'state.sqlite']];
  for (let steps = 0; steps <= moves.length; steps++) {
    const folder = mkdtempSync(join(scratch, 'killed-'));
    cpSync(from.folder, folder, { recursive: true });
    mkdirSync(join(folder, 'replaced'));
    for (const [one, other] of moves.slice(0, steps)) renameSync(join(folder, one), join(folder, other));
    const { open } = real(folder);
    const again = open();
    assert.deepEqual([await idsIn(again), (await again.copy.noted()).life, readFileSync(join(folder, 'key.pem'), 'utf8')], [['one'], 'a second life', 'a key'], `after ${steps} steps`);
    assert.deepEqual([existsSync(join(folder, 'back')), readdirSync(join(folder, 'replaced')).filter((name) => !name.includes('-')).toSorted()], [false, ['areas', 'places.sqlite', 'state.sqlite']]);
  }
});
