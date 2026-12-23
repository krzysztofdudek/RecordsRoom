import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { emptyDisk } from '../../../../sim/ports/store/records/records.ts';
import { registerOn } from '../../../../sim/ports/store/records/register.ts';
import { registersIn } from '../../../../src/store/records/adapters/register/file.ts';
import type { Register } from '../../../../src/store/records/offers.ts';

/** `open` is a writer's start on the same disk. */
type Side = { open(): Register; spoil(): void };

function contract(side: string, make: () => Side) {
  test(`${side} register: knows what stands in an area and how far each file was, also after a start`, async () => {
    const at = make();
    const first = at.open();
    assert.deepEqual([await first.has('a1', 'one'), await first.files('a1')], [false, {}]);
    await first.add('a1', [{ sum: 'one', number: 5, file: '2026-12-14.1' }, { sum: 'two', number: 3, file: '2026-12-07.1' }]);
    await first.add('a1', [{ sum: 'one', number: 4, file: '2026-12-14.1' }]);
    const again = at.open();
    assert.deepEqual([await again.has('a1', 'one'), await again.has('a1', 'two'), await again.has('a2', 'one')], [true, true, false]);
    assert.deepEqual(await again.files('a1'), { '2026-12-14.1': 5, '2026-12-07.1': 3 });
  });
  for (const how of ['damaged', 'cleared'] as const) {
    test(`${side} register: one that is ${how} is empty, to be made again from the records`, async () => {
      const at = make();
      const first = at.open();
      await first.add('a1', [{ sum: 'one', number: 5, file: '2026-12-14.1' }]);
      if (how === 'cleared') await first.clear('a1');
      else at.spoil();
      const again = at.open();
      assert.deepEqual([await again.has('a1', 'one'), await again.files('a1')], [false, {}]);
    });
  }
}

contract('simulated', () => {
  const disk = emptyDisk();
  return { open: () => registerOn(disk), spoil: () => { disk.registers.clear(); } };
});

const scratch = mkdtempSync(join(tmpdir(), 'register-'));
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
      const register = registersIn(folder);
      opened.push(register);
      return register;
    },
    spoil: () => {
      for (const one of opened.splice(0)) one.close();
      writeFileSync(join(folder, 'areas/a1/register.sqlite'), 'no database, but long enough to be read as the head of one.'.repeat(4));
    },
  };
});
