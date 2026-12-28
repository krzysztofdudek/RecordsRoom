import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { givenOn, type GivenFile } from '../../../../sim/ports/store/handing/given.ts';
import { mayRead, signOf } from '../../../../src/both/areas/offers.ts';
import { givenIn } from '../../../../src/store/handing/adapters/given/file.ts';
import type { Given } from '../../../../src/store/handing/offers.ts';

const CARDS = ['Halden', 'Studio'].map((name) => ({ name, read_by: ['mill'], agents_on: ['mill'], sources: [] }));
const [HALDEN, STUDIO] = [mayRead(CARDS, 'mill', 'Halden')!, mayRead(CARDS, 'mill', 'Studio')!];
const AT = '2026-12-15T08:30:00.000Z';
const REST = { key: 'ha-5kfw8j3tyf', after: { id: 'messages/two', at: AT, number: 2 }, end: { id: 'messages/nine', at: AT, number: 9 }, letters: 0 };

/** `open` is a reader's start on the same disk. `isFull` from now on. */
function contract(side: string, make: () => { open(): Given; fill(): void }) {
  test(`${side} given: a conversation has the keys that it got, also after a start and in another week, and no other has them`, async () => {
    const { open } = make();
    const first = open();
    assert.equal(await first.has(HALDEN, 'ha-one', 't3/scanner'), false);
    await first.note(HALDEN, AT, { to: ['t3/scanner', 'claude-code/7f3a'], keys: ['ha-one', 'ha-two'] });
    await first.note(HALDEN, '2026-12-22T08:30:00.000Z', { to: ['t3/scanner'], keys: ['ha-one', 'ha-three'] });
    const again = open();
    const has = (key: string, conversation: string, leave = HALDEN) => again.has(leave, key, conversation);
    assert.deepEqual([await has('ha-one', 't3/scanner'), await has('ha-two', 'claude-code/7f3a'), await has('ha-three', 't3/scanner')], [true, true, true]);
    assert.deepEqual([await has('ha-three', 'claude-code/7f3a'), await has('ha-four', 't3/scanner'), await has('ha-one', 't3/scanner', STUDIO)], [false, false, false]);
  });
  test(`${side} given: a page goes on where it ended, also in another week, and only in its area`, async () => {
    const { open } = make();
    await open().note(HALDEN, AT, { to: ['t3/scanner'], keys: ['ha-one'], next: { key: 'ha-next-8qd4m2vkmv', rest: REST } });
    const again = open();
    await again.note(HALDEN, '2026-12-22T08:30:00.000Z', { to: ['t3/scanner'], keys: ['ha-one'] });
    assert.deepEqual([await again.goesOn(HALDEN, 'ha-next-8qd4m2vkmv'), await again.goesOn(HALDEN, 'ha-one'), await again.goesOn(STUDIO, 'ha-next-8qd4m2vkmv')], [REST, undefined, undefined]);
  });
  test(`${side} given: what cannot be written is a fault, and nothing of it stands`, async () => {
    const { open, fill } = make();
    fill();
    await assert.rejects(async () => open().note(HALDEN, AT, { to: ['t3/scanner'], keys: ['ha-one'] }));
    assert.equal(await open().has(HALDEN, 'ha-one', 't3/scanner'), false);
  });
}

contract('simulated', () => {
  const files: GivenFile = new Map();
  let isFull = false;
  return { open: () => givenOn(files, () => isFull), fill: () => { isFull = true; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'given-'));
const opened: { close(): void }[] = [];
after(() => {
  for (const one of opened) one.close();
  rmSync(scratch, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  return {
    open: () => {
      for (const one of opened.splice(0)) one.close();
      const given = givenIn(folder);
      opened.push(given);
      return given;
    },
    fill: () => chmodSync(folder, 0o500),
  };
});

test('no key and no name of a conversation of one area lies in the folder of another', async () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const given = givenIn(folder);
  opened.push(given);
  await given.note(HALDEN, AT, { to: ['t3/scanner'], keys: ['ha-one'] });
  assert.ok(readFileSync(join(folder, 'areas', signOf('Halden'), 'given/2026-12-14.sqlite-wal')).includes('t3/scanner'));
  assert.equal(existsSync(join(folder, 'areas', signOf('Studio'))), false);
});
