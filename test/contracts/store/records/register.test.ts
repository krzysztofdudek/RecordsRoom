import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { registerOn } from '../../../../sim/ports/store/records/register.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import { registersIn } from '../../../../src/store/records/adapters/register/file.ts';
import { placesOn } from '../../../../sim/ports/store/records/places.ts';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { mayBring } from '../../../../src/both/areas/offers.ts';
import { placesIn } from '../../../../src/store/records/adapters/places/file.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import { catchUp, takeIn, type Files, type Places, type Records, type Register } from '../../../../src/store/records/offers.ts';

/** `open` is a writer's start on the same disk. */
type Side = { open(): Register; spoil(): void };

function contract(side: string, make: () => Side) {
  test(`${side} register: knows what stands in an area and how far each file was, also after a start`, async () => {
    const at = make();
    const first = at.open();
    assert.deepEqual([await first.numberOf('a1', 'one'), await first.files('a1')], [undefined, {}]);
    await first.add('a1', [{ sum: 'one', number: 5, file: '2026-12-14.1' }, { sum: 'two', number: 3, file: '2026-12-07.1' }]);
    await first.add('a1', [{ sum: 'one', number: 4, file: '2026-12-14.1' }]);
    const again = at.open();
    assert.deepEqual([await again.numberOf('a1', 'one'), await again.numberOf('a1', 'two'), await again.numberOf('a2', 'one')], [5, 3, undefined]);
    assert.deepEqual(await again.files('a1'), { '2026-12-14.1': 5, '2026-12-07.1': 3 });
  });
  test(`${side} register: knows what opens a piece, and the last one that a key opens, also after a start`, async () => {
    const at = make();
    const first = at.open();
    const kept = (number: number, key: string) => ({ number, key, within: 'ha-returns', file: '2026-12-14.1', came: '2026-12-15T08:30:00.000Z', computer: 'kestrel' });
    await first.add('a1', [{ sum: 'one', number: 3, file: '2026-12-14.1' }], [kept(3, 'ha-one'), kept(5, 'ha-one'), kept(4, 'ha-two')]);
    const again = at.open();
    assert.deepEqual([await again.keyOf('a1', 3), await again.keyOf('a1', 4), await again.keyOf('a1', 6), await again.keyOf('a2', 3)], ['ha-one', 'ha-two', undefined, undefined]);
    assert.deepEqual([await again.lastOf('a1', 'ha-one'), await again.lastOf('a1', 'ha-two'), await again.lastOf('a1', 'ha-returns'), await again.lastOf('a2', 'ha-one')], [5, 4, undefined, undefined]);
  });
  test(`${side} register: what is held is seen by this writer alone, and stands once it is settled`, async () => {
    const at = make();
    const first = at.open();
    const file = '2026-12-14.1';
    const kept = (number: number) => ({ number, key: 'ha-one', file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel' });
    const seen = async (register: Register) => [await register.numberOf('a1', 'one'), await register.keyOf('a1', 4), await register.lastOf('a1', 'ha-one'), await register.files('a1'), await register.numberOf('a2', 'one')];
    await first.add('a1', [{ sum: 'one', number: 3, file }], [kept(3)]);
    const holding = async (register: Register) => {
      await register.hold();
      await register.add('a1', [{ sum: 'one', number: 4, file }], [kept(4)]);
      await register.add('a1', [{ sum: 'two', number: 5, file }], [kept(5)]);
      await register.add('a2', [{ sum: 'one', number: 6, file }]);
    };
    await holding(first);
    assert.deepEqual(await seen(first), [4, 'ha-one', 5, { [file]: 5 }, 6]);
    const again = at.open();
    assert.deepEqual(await seen(again), [3, undefined, 3, { [file]: 3 }, undefined]);
    await holding(again);
    await again.settle();
    assert.deepEqual(await seen(at.open()), [4, 'ha-one', 5, { [file]: 5 }, 6]);
  });
  test(`${side} register: says that it is being made, from when it is cleared until no more comes, also after a start`, async () => {
    const at = make();
    const first = at.open();
    const isMade = async () => at.open().isMade('a1');
    assert.equal(await first.isMade('a1'), true);
    await first.clear('a1');
    const cleared = await isMade();
    await at.open().add('a1', [{ sum: 'one', number: 1, file: '2026-12-14.1' }], [], true);
    const half = await isMade();
    await at.open().add('a1', [{ sum: 'two', number: 2, file: '2026-12-14.1' }]);
    assert.deepEqual([cleared, half, await isMade()], [false, false, true]);
  });
  test(`${side} register: when it is cleared, only the keys of what stands in a damaged file stay`, async () => {
    const register = make().open();
    const kept = (number: number, file: string) => ({ number, key: `ha-${number}`, file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel' });
    await register.add('a1', [{ sum: 'one', number: 1, file: '2026-12-07.1' }, { sum: 'two', number: 2, file: '2026-12-14.1' }], [kept(1, '2026-12-07.1'), kept(2, '2026-12-14.1')]);
    await register.clear('a1', ['2026-12-07.1']);
    assert.deepEqual([await register.keyOf('a1', 1), await register.keyOf('a1', 2), await register.numberOf('a1', 'one'), await register.files('a1')], ['ha-1', undefined, undefined, {}]);
  });
  for (const how of ['damaged', 'cleared'] as const) {
    test(`${side} register: one that is ${how} is empty, to be made again from the records`, async () => {
      const at = make();
      const first = at.open();
      await first.add('a1', [{ sum: 'one', number: 5, file: '2026-12-14.1' }]);
      if (how === 'cleared') await first.clear('a1');
      else at.spoil();
      const again = at.open();
      assert.deepEqual([await again.numberOf('a1', 'one'), await again.files('a1')], [undefined, {}]);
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

const KEYS = { chance: seededChance('keys'), here: 'harbor' };
type Ports = { records: Records; files: Files; register: Register; places: Places };
type Brought = { source: string; version: string; names?: string[]; text: string };
/** What is decided when a thing comes, over all three ports of the records. `open` is a writer's start on the same disk. */
function decided(side: string, make: () => { open(): Ports }) {
  const LEAVE = mayBring([{ name: 'Halden', read_by: [], agents_on: ['kestrel'], sources: [] }], 'kestrel', 'Halden', 'documents')!;
  const clock = movedTime().clock('2026-12-15T08:30:00.000Z');
  const bring = async (ports: Ports, ...all: Brought[]) => { for (const one of all) assert.equal(await takeIn({ clock, ...KEYS, ...ports }, LEAVE, 'kestrel', { area: 'Halden', place: 'returns', id: 'one', ...one }), 'here'); };
  const held = async ({ records }: Ports) => {
    const read = await records.after((await records.areas())[0]!, '2026-12-14.1', 0, 99);
    return typeof read === 'string' ? read : read.pieces.map(({ text, names }) => ({ text, names }));
  };
  const monday = { source: 'claude-code', version: '1', text: 'It starts on Monday.' };
  const friday = { ...monday, text: 'It starts on Friday.' };
  const [first, second] = [{ source: 'documents', version: 'a', text: '18 January' }, { source: 'documents', version: 'b', text: '11 January' }];
  const CASES: [string, Brought[], Brought][] = [
    ['a line that comes twice stands once', [], monday],
    ['another text under the same version stands beside the first', [monday], friday],
    ['a text that was changed back stands again', [first, second], first],
    ['a further name stands beside the thing that is here', [monday], { ...monday, names: ['old/1'] }],
  ];
  for (const [what, before, last] of CASES) {
    test(`${side} register: ${what}, also after a stop before it was noted`, async () => {
      const at = make();
      const stopped = at.open();
      await bring(stopped, ...before);
      await assert.rejects(bring({ ...stopped, register: { ...stopped.register, add: async () => { throw new Error('the power is cut'); } } }, last), /the power is cut/);
      const ports = at.open();
      await catchUp({ ...ports, ...KEYS });
      await bring(ports, last, last);
      assert.deepEqual(await held(ports), [...before, last].map(({ text, names }) => ({ text, names })));
      if (last !== first) await bring(ports, ...before, last);
      assert.equal((await held(ports)).length, before.length + 1);
    });
  }
}

decided('simulated', () => {
  const disk = emptyDisk();
  return {
    open: () => {
      disk.held = false;
      return { records: recordsOn(disk), files: filesOn(disk), register: registerOn(disk), places: placesOn(disk) };
    },
  };
});
decided('real', () => {
  const folder = mkdtempSync(join(scratch, 'decided-'));
  return {
    open: () => {
      for (const one of opened.splice(0)) one.close();
      const ports = { records: recordsIn(folder), register: registersIn(folder), places: placesIn(folder) };
      opened.push(...Object.values(ports));
      return { ...ports, files: attachmentsIn(folder) };
    },
  };
});
