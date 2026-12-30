import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
import { callsApart, catchUp, letGo, takeIn, type Files, type Places, type Records, type Register } from '../../../../src/store/records/offers.ts';

/** `open` is a writer's start on the same disk. */
type Side = { open(): Register; spoil(): void; /** As a release left it that noted no calls. */ ages(): void };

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
    const kept = (number: number) => ({ number, key: 'ha-one', file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel', calls: ['c1'] });
    const seen = async (register: Register) => [(await register.withCalls('a1', ['c1'])).flatMap(({ numbers }) => numbers).toSorted(), await register.numberOf('a1', 'one'), await register.keyOf('a1', 4), await register.lastOf('a1', 'ha-one'), await register.files('a1'), await register.numberOf('a2', 'one')];
    await first.add('a1', [{ sum: 'one', number: 3, file }], [kept(3)]);
    const holding = async (register: Register) => {
      await register.hold();
      await register.add('a1', [{ sum: 'one', number: 4, file }], [kept(4)]);
      await register.add('a1', [{ sum: 'two', number: 5, file }], [kept(5)]);
      await register.add('a2', [{ sum: 'one', number: 6, file }]);
    };
    await holding(first);
    assert.deepEqual(await seen(first), [[3, 4, 5], 4, 'ha-one', 5, { [file]: 5 }, 6]);
    const again = at.open();
    assert.deepEqual(await seen(again), [[3], 3, undefined, 3, { [file]: 3 }, undefined]);
    await holding(again);
    await again.settle();
    assert.deepEqual(await seen(at.open()), [[3, 4, 5], 4, 'ha-one', 5, { [file]: 5 }, 6]);
  });
  test(`${side} register: tells which pieces hold a call, and forgets what is taken out of a file, also after a start`, async () => {
    const at = make();
    const first = at.open();
    const [file, other] = ['2026-12-14.1', '2026-12-07.1'];
    const kept = (number: number, key: string, file: string, ...calls: string[]) => ({ number, key, file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel', calls });
    await first.add('a1', [{ sum: 'one', number: 3, file }, { sum: 'two', number: 5, file }, { sum: 'again', number: 3, file }, { sum: 'again', number: 5, file }, { sum: 'far', number: 4, file: other }], [kept(3, 'ha-one', file, 'c1'), kept(5, 'ha-two', file, 'c1', 'c2'), kept(4, 'ha-far', other, 'c1', 'c3')]);
    const having = async (register: Register, ...calls: string[]) => (await register.withCalls('a1', calls)).map(({ file, numbers }) => [file, ...numbers.toSorted()]).toSorted();
    assert.deepEqual([await having(first, 'c1'), await having(first, 'c3', 'c2'), await having(first, 'none'), await first.withCalls('a2', ['c1'])], [[[other, 4], [file, 3, 5]], [[other, 4], [file, 5]], [], []]);
    assert.deepEqual([await first.highestIn('a1', file, [5]), await first.highestIn('a1', file, []), await first.highestIn('a1', file, [3, 5])], [3, 5, 0]);
    await first.remove('a1', file, [{ number: 5, sums: ['two', 'one', 'again', 'c1', 'c2'] }], 3);
    for (const register of [first, at.open()]) {
      assert.deepEqual(await Promise.all(['one', 'two', 'again', 'far'].map((sum) => register.numberOf('a1', sum))), [3, undefined, undefined, 4]);
      assert.deepEqual([await register.keyOf('a1', 5), await register.lastOf('a1', 'ha-two'), await register.keyOf('a1', 3), await register.files('a1')], [undefined, undefined, 'ha-one', { [file]: 3, [other]: 4 }]);
      assert.deepEqual([await having(register, 'c1'), await having(register, 'c2')], [[[other, 4], [file, 3]], []]);
    }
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
  test(`${side} register: when it is cleared, only the keys and the calls of what stands in a damaged file stay`, async () => {
    const register = make().open();
    const kept = (number: number, file: string) => ({ number, key: `ha-${number}`, file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel', calls: ['c1'] });
    await register.add('a1', [{ sum: 'one', number: 1, file: '2026-12-07.1' }, { sum: 'two', number: 2, file: '2026-12-14.1' }], [kept(1, '2026-12-07.1'), kept(2, '2026-12-14.1')]);
    await register.clear('a1', ['2026-12-07.1']);
    assert.deepEqual([await register.keyOf('a1', 1), await register.keyOf('a1', 2), await register.numberOf('a1', 'one'), await register.files('a1'), await register.withCalls('a1', ['c1'])], ['ha-1', undefined, undefined, {}, [{ file: '2026-12-07.1', numbers: [1] }]]);
  });
  test(`${side} register: one of a release that noted no calls is made again from the records, and until then it says so`, async () => {
    const at = make();
    const file = '2026-12-14.1';
    const one = (number: number) => ({ number, key: 'ha-one', file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel', calls: ['c1'] });
    await at.open().add('a1', [{ sum: 'one', number: 3, file }], [one(3)]);
    at.ages();
    const again = at.open();
    assert.deepEqual([await again.files('a1'), await again.isMade('a1'), await again.keyOf('a1', 3)], [{}, false, 'ha-one']);
    await again.add('a1', [{ sum: 'one', number: 3, file }], [one(3)]);
    const made = at.open();
    assert.deepEqual([await made.files('a1'), await made.isMade('a1'), await made.withCalls('a1', ['c1'])], [{ [file]: 3 }, true, [{ file, numbers: [3] }]]);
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
  return { open: () => registerOn(disk), spoil: () => { disk.registers.clear(); }, ages: () => { for (const one of disk.registers.values()) delete one.calls; } };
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
    ages: () => {
      for (const one of opened.splice(0)) one.close();
      const file = new DatabaseSync(join(folder, 'areas/a1/register.sqlite'));
      file.exec('drop table calls');
      file.close();
    },
  };
});

test('real register: once nothing holds a call no row of it stays in the file', async () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const register = registersIn(folder);
  const file = '2026-12-14.1';
  const kept = (number: number, ...calls: string[]) => ({ number, key: `ha-${number}`, file, came: '2026-12-15T08:30:00.000Z', computer: 'kestrel', calls });
  await register.add('a1', [{ sum: 'one', number: 1, file }], [kept(1, 'c1'), kept(2, 'c1', 'c2')]);
  const noted = () => {
    const reads = new DatabaseSync(join(folder, 'areas/a1/register.sqlite'), { readOnly: true });
    try {
      return reads.prepare('select sum, number from calls order by number, sum').all().map(({ sum, number }) => [sum, number]);
    } finally {
      reads.close();
    }
  };
  await register.remove('a1', file, [{ number: 2, sums: ['c1', 'c2'] }], 1);
  assert.deepEqual(noted(), [['c1', 1]]);
  await register.clear('a1');
  assert.deepEqual(noted(), []);
  register.close();
});

const KEYS = { chance: seededChance('keys'), here: 'harbor' };
type Ports = { records: Records; files: Files; register: Register; places: Places };
type Brought = { source: string; version: string; names?: string[]; text: string };
/** What is decided when a thing comes, over all three ports of the records. `open` is a writer's start on the same disk. */
function decided(side: string, make: () => { open(): Ports; /** Somebody reads the first file of the area, until they are told to stop. */ reads(area: string): () => void }) {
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
  test(`${side} register: a command that comes with its result goes apart without a look into the week, however much stands there`, async () => {
    const { records, ...others } = make().open();
    const ports = { ...others, records: { ...records, these: async () => { throw new Error('looked into the week'); } } };
    const line = (id: string, role: string, block: object) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: '2026-12-15T08:30:00.000Z', text: JSON.stringify({ type: role, uuid: id, message: { role, id, content: [block] } }) });
    const pair = (n: number) => [line(`asks ${n}`, 'assistant', { type: 'tool_use', id: `c${n}`, name: 'Bash', input: { command: 'cat drivers.csv' } }), line(`hears ${n}`, 'user', { type: 'tool_result', tool_use_id: `c${n}`, content: n ? 'Lena Brandt,44051401359' : 'three crates' })];
    const said: unknown[] = [];
    for (const things of [pair(0), pair(1), pair(2)]) for (const thing of things) {
      said.push(await takeIn({ clock, ...KEYS, ...ports }, LEAVE, 'kestrel', thing, callsApart(things)));
      if (said.at(-1) === 'apart') said.push(await letGo({ ...ports, ...KEYS, hide: async () => {} }, LEAVE, thing));
    }
    assert.deepEqual(said, ['here', 'here', 'apart', true, 'apart', true, 'apart', true, 'apart', true]);
  });
  test(`${side} register: what is kept apart is read once for the register and the places, and not again at each start`, async () => {
    const at = make();
    const line = (id: string, content: string) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: '2026-12-15T08:30:00.000Z', text: JSON.stringify({ type: 'user', uuid: id, message: { role: 'user', id, content: [{ type: 'tool_result', tool_use_id: id, content }] } }) });
    const first = at.open();
    for (const [thing, said] of [[line('listed', 'Lena Brandt,44051401359'), 'apart'], [line('counted', 'three crates'), 'here']] as const) assert.equal(await takeIn({ clock, ...KEYS, ...first }, LEAVE, 'kestrel', thing), said);
    const start = async (ports: Ports) => {
      const read: string[] = [];
      const notedAfter: Records['notedAfter'] = async (area, from, most) => {
        const some = await ports.records.notedAfter(area, from, most);
        read.push(...some.map(({ id }) => id));
        return some;
      };
      await catchUp({ ...ports, ...KEYS, records: { ...ports.records, notedAfter } });
      return read;
    };
    assert.deepEqual(await start(at.open()), []);
    const none: Places = { of: async () => [], add: async () => {}, hold: async () => {}, settle: async () => {}, upTo: async () => 0 };
    assert.deepEqual((await start({ ...at.open(), places: none })).toSorted(), ['counted', 'listed']);
  });
  test(`${side} register: while somebody reads the week, a command alone in its file is asked for again each time, also after a start, and goes once they have read`, async () => {
    const at = make();
    const line = (id: string, role: string, block: object) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: '2026-12-15T08:30:00.000Z', text: JSON.stringify({ type: role, uuid: id, message: { role, id, content: [block] } }) });
    const listed = line('listed', 'user', { type: 'tool_result', tool_use_id: 'c1', content: 'Lena Brandt,44051401359' });
    const take = (ports: Ports, thing: typeof listed) => takeIn({ clock, ...KEYS, ...ports }, LEAVE, 'kestrel', thing);
    const goes = (ports: Ports) => letGo({ ...ports, ...KEYS, hide: async () => {} }, LEAVE, listed);
    const first = at.open();
    assert.equal(await take(first, line('lists', 'assistant', { type: 'tool_use', id: 'c1', name: 'Bash', input: { command: 'cat drivers.csv' } })), 'here');
    const [area] = await first.records.areas() as [string];
    const stop = at.reads(area);
    assert.equal(await take(first, listed), 'apart');
    assert.deepEqual([await goes(first), await goes(first)], [false, false]);
    const again = at.open();
    await catchUp({ ...again, ...KEYS });
    assert.deepEqual([await take(again, listed), await goes(again), (await held(again)).length], ['apart', false, 1]);
    stop();
    assert.deepEqual([await goes(again), await held(again), await again.register.files(area)], [true, [], { '2026-12-14.1': 0 }]);
  });
}

decided('simulated', () => {
  const disk = emptyDisk();
  return {
    open: () => {
      disk.held = false;
      return { records: recordsOn(disk), files: filesOn(disk), register: registerOn(disk), places: placesOn(disk) };
    },
    reads: () => {
      disk.isRead = true;
      return () => { disk.isRead = false; };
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
    reads: (area) => {
      const file = new DatabaseSync(join(folder, 'areas', area, 'records/2026-12-14.1.sqlite'), { readOnly: true });
      file.exec('begin');
      file.prepare('select count(*) from pieces').get();
      return () => file.close();
    },
  };
});

test('real register: one that was closed is not read through at the next open, and one that was not, or that a reader reports, is', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'register-marks-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const path = `${folder}/areas/a1/register.sqlite`;
  const first = registersIn(folder);
  await first.add('a1', [{ sum: 'one', number: 1, file: '2026-12-14.1' }], [{ number: 1, key: 'ha-one', file: '2026-12-14.1', came: '2026-12-15T08:30:00.000Z', computer: 'kestrel' }]);
  assert.equal(existsSync(`${path}.sound`), false);
  first.close();
  assert.equal(existsSync(`${path}.sound`), true);
  // An index that no look for a sum touches, so only reading the file through finds that it is no page any more.
  const file = new DatabaseSync(path);
  const { rootpage, page_size: size } = file.prepare("select rootpage, page_size from sqlite_master, pragma_page_size where name = 'by_key'").get() as { rootpage: number; page_size: number };
  file.close();
  /** Spoilt while it is open, so that the mark of its end fits the spoilt file. */
  const marked = async () => {
    const register = registersIn(folder);
    await register.files('a1');
    const bytes = readFileSync(path);
    bytes.fill(0xff, (rootpage - 1) * size, rootpage * size);
    writeFileSync(path, bytes);
    register.close();
  };
  const holds = async () => {
    const register = registersIn(folder);
    const number = await register.numberOf('a1', 'one');
    assert.equal(existsSync(`${path}.sound`), false);
    register.close();
    return number;
  };
  await marked();
  assert.equal(await holds(), 1, 'it is taken as it was left');
  await marked();
  writeFileSync(`${path}.damaged`, '');
  assert.deepEqual([await holds(), existsSync(`${path}.damaged`)], [undefined, false], 'read through, and made anew');
});
