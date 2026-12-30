import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { ordersOn } from '../../../../sim/ports/store/person/orders.ts';
import { ordersIn } from '../../../../src/store/person/adapters/orders/file.ts';
import type { Key, Orders } from '../../../../src/store/person/offers.ts';

const AT = '2026-12-15T08:30:00.000Z';

/** `open` is a writer's start on the same disk. */
function contract(side: string, make: () => () => Orders) {
  test(`${side} orders: a key is known by its computer, also after a start, and stands once, by its last name`, async () => {
    const open = make();
    const first = open();
    assert.deepEqual(await first.keys(), []);
    await first.give('kestrel', 'one');
    await first.give('mill', 'two');
    await first.give('finch', 'one');
    assert.deepEqual(await open().keys(), [{ name: 'finch', key: 'one' }, { name: 'mill', key: 'two' }]);
  });
  test(`${side} orders: a key that was taken back stays so, with its first day, also when it is given again`, async () => {
    const open = make();
    const first = open();
    await first.give('kestrel', 'one');
    await first.give('mill', 'two');
    await first.takeBack('kestrel', AT);
    await first.give('kestrel', 'one');
    await first.give('kestrel', 'three');
    assert.deepEqual(await open().keys(), [{ name: 'kestrel', key: 'one', takenBack: AT }, { name: 'mill', key: 'two' }, { name: 'kestrel', key: 'three' }]);
    await open().takeBack('kestrel', '2026-12-16T08:30:00.000Z');
    assert.deepEqual((await open().keys()).map((one) => one.takenBack), [AT, undefined, '2026-12-16T08:30:00.000Z']);
  });
  test(`${side} orders: before the first day no rights are kept, then the last ones that were, also none at all, and also after a start`, async () => {
    const open = make();
    assert.equal(await open().rights(), undefined);
    const rights = [{ area: 'Studio', computer: 'mill', may: 'read' as const }, { area: 'Studio', computer: 'mill', may: 'bring' as const, kind: 'teams' }];
    await open().keepRights(rights);
    assert.deepEqual(await open().rights(), rights);
    await open().keepRights([]);
    assert.deepEqual(await open().rights(), []);
  });
  test(`${side} orders: what the person said of an older archive's things is kept for each computer, the last word for each thing, also after a start`, async () => {
    const open = make();
    assert.deepEqual(await open().areas(), {});
    await open().keepAreas('kestrel', { 'session/1': 'Studio', 'session/2': null });
    await open().keepAreas('mill', { 'session/1': 'Halden' });
    await open().keepAreas('kestrel', { 'session/2': 'Halden', 'session/3': null });
    assert.deepEqual(await open().areas(), { kestrel: { 'session/1': 'Studio', 'session/2': 'Halden', 'session/3': null }, mill: { 'session/1': 'Halden' } });
  });
  test(`${side} orders: the search by meaning is on until the person says otherwise, and their last word counts, also after a start`, async () => {
    const open = make();
    const heard = [await open().means()];
    for (const means of ['off', { from: '19:00', to: '07:00' }, 'on'] as const) {
      await open().keepMeans(means);
      heard.push(await open().means());
    }
    assert.deepEqual(heard, ['on', 'off', { from: '19:00', to: '07:00' }, 'on']);
  });
  test(`${side} orders: the Ollama that the person named last counts, until they take the word back`, async () => {
    const open = make();
    const heard = [await open().there()];
    for (const there of [{ address: 'https://mill.example', model: 'bge-m3' }, { address: 'https://finch.example', model: 'other' }, undefined]) {
      await open().keepThere(there);
      heard.push(await open().there());
    }
    assert.deepEqual(heard, [undefined, { address: 'https://mill.example', model: 'bge-m3' }, { address: 'https://finch.example', model: 'other' }, undefined]);
  });
}

contract('simulated', () => {
  const disk = { keys: [] as Key[] };
  return () => ordersOn(disk);
});

const scratch = mkdtempSync(join(tmpdir(), 'orders-'));
const opened: { close(): void }[] = [];
const shut = () => { for (const one of opened.splice(0)) one.close(); };
after(() => {
  shut();
  rmSync(scratch, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  return () => {
    shut();
    const orders = ordersIn(folder);
    opened.push(orders);
    return orders;
  };
});

test('real orders: a word about the search by meaning that nobody can read any more fetches nothing', async () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const orders = ordersIn(folder);
  opened.push(orders);
  await orders.keepMeans('on');
  const file = new DatabaseSync(join(folder, 'orders.sqlite'));
  file.exec("update meaning set means = '{'");
  file.close();
  assert.equal(await orders.means(), 'off');
});
