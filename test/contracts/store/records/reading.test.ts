import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { placesOn } from '../../../../sim/ports/store/records/places.ts';
import { readingOn } from '../../../../sim/ports/store/records/reading.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { registerOn } from '../../../../sim/ports/store/records/register.ts';
import { mayBring, mayRead, signOf } from '../../../../src/both/areas/offers.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import { placesIn } from '../../../../src/store/records/adapters/places/file.ts';
import { readingIn } from '../../../../src/store/records/adapters/reading/files.ts';
import { isSound, pickedFrom } from '../../../../src/store/records/adapters/records/picked.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import { registersIn } from '../../../../src/store/records/adapters/register/file.ts';
import { takeIn, type Reading } from '../../../../src/store/records/offers.ts';

const CARDS = ['Halden', 'Studio'].map((name) => ({ name, read_by: ['mill'], agents_on: ['kestrel', 'mill'], sources: ['workspace', 'older'].map((kind) => ({ kind, on: 'mill' })) }));
const [HALDEN, STUDIO] = CARDS.map(({ name }) => mayRead(CARDS, 'mill', name)!) as [ReturnType<typeof mayRead> & object, ReturnType<typeof mayRead> & object];
type Side = { ports: Omit<Parameters<typeof takeIn>[0], 'clock' | 'chance' | 'here'>; reading: Reading; pack(now: string): Promise<boolean | 'more'>; spoil(): void; loseRegister(): void };

function contract(side: string, make: () => Side) {
  const open = () => {
    const { ports, ...at } = make();
    const clock = movedTime().clock('2026-12-15T08:30:00.000Z');
    const chance = seededChance('reading');
    return {
      ...at,
      register: ports.register,
      clock,
      bring: async (id: string, more: { area?: string; source?: string; place?: string; text?: string; names?: string[]; computer?: string; said?: string } = {}) => {
        const { computer = 'mill', area = 'Halden', source = 'claude-code' } = more;
        const thing = { area, source, place: 'returns', id, version: more.text ?? '1', text: `After the audit, ${id}.`, ...more };
        assert.equal(await takeIn({ ...ports, clock, chance, here: 'harbor' }, mayBring(CARDS, computer, area, source)!, computer, thing), 'here');
      },
    };
  };
  const pieceOf = async (reading: Reading, number: number) => {
    const [kept] = await reading.kept(HALDEN, [number]);
    const [piece] = kept ? await reading.pieces(HALDEN, [kept]) : [];
    return piece && 'text' in piece ? piece.text : piece?.damaged;
  };

  test(`${side} reading: an area into which nothing came has nothing, and says so`, async () => {
    const { reading } = open();
    assert.deepEqual([await reading.files(HALDEN), await reading.unread(HALDEN), await reading.next(HALDEN, '2026-12-14.1', 0), await reading.cameBefore(HALDEN, 9), await reading.cameFrom(HALDEN, 'mill'), await reading.kept(HALDEN, [1]), await reading.opened(HALDEN, 'ha-7xk3paw57b'), await reading.pieces(HALDEN, []), await reading.isElsewhere(HALDEN, 'mill', [{ source: 't3', place: 'one' }])], [{}, [], undefined, undefined, undefined, [], undefined, [], false]);
  });

  test(`${side} reading: how far each file goes, what came behind a number and before it, and when a computer brought last`, async () => {
    const { reading, bring, clock } = open();
    await bring('one', { computer: 'kestrel' });
    clock.set('2026-12-15T09:30:00.000Z');
    await bring('older', { said: '2026-12-01T09:00:00Z' });
    clock.set('2026-12-15T10:30:00.000Z');
    await bring('two');
    assert.deepEqual(await reading.files(HALDEN), { '2026-12-14.1': 3, '2026-11-30.1': 2 });
    assert.deepEqual([await reading.next(HALDEN, '2026-12-14.1', 0), await reading.next(HALDEN, '2026-12-14.1', 1), await reading.next(HALDEN, '2026-12-14.1', 3)], [{ number: 1, came: '2026-12-15T08:30:00.000Z' }, { number: 3, came: '2026-12-15T10:30:00.000Z' }, undefined]);
    assert.deepEqual([await reading.cameBefore(HALDEN, 3), await reading.cameBefore(HALDEN, 1)], ['2026-12-15T09:30:00.000Z', undefined]);
    assert.deepEqual([await reading.cameFrom(HALDEN, 'kestrel'), await reading.cameFrom(HALDEN, 'mill'), await reading.cameFrom(HALDEN, 'wren')], ['2026-12-15T08:30:00.000Z', '2026-12-15T10:30:00.000Z', undefined]);
  });

  test(`${side} reading: a file is read in the folder in which its piece lies, and none that is kept apart or of another area`, async () => {
    const { ports, reading } = make();
    const [bytes, sum] = [Buffer.from('Seven shelves.'), createHash('sha256').update('Seven shelves.').digest('hex')];
    await ports.files.put(`${signOf('Halden')}/older`, { sum, size: bytes.length, from: 0, bytes });
    const read = async (leave: typeof HALDEN, file: string) => { const its = await reading.bytes(leave, file, sum, 6, 5); return its && Buffer.from(its).toString(); };
    assert.deepEqual([await read(HALDEN, 'older/2026-12-14.1'), await read(HALDEN, '2026-12-14.1'), await read(STUDIO, 'older/2026-12-14.1')], ['shelv', undefined, undefined]);
    await ports.files.setApart(`${signOf('Halden')}/older`, sum);
    assert.equal(await read(HALDEN, 'older/2026-12-14.1'), undefined);
  });

  test(`${side} reading: a key opens its thing, that of a conversation the last piece of it, and a name of another tool the same`, async () => {
    const { reading, bring } = open();
    await bring('one', { names: ['meeting/2026-12-07-returns-weekly'] });
    await bring('two');
    await bring('three', { place: 'audit' });
    const [one, two, three] = await reading.kept(HALDEN, [1, 2, 3]);
    assert.match(one!.key, /^ha-[a-hjkmnp-z1-9]{10}$/);
    assert.equal(new Set([one!.key, two!.key, three!.key, one!.within, three!.within]).size, 5);
    assert.equal(one!.within, two!.within);
    assert.deepEqual([await reading.opened(HALDEN, one!.key), await reading.opened(HALDEN, one!.within!), await reading.opened(HALDEN, 'meeting/2026-12-07-returns-weekly')], [{ number: 1, whole: false }, { number: 2, whole: true }, { number: 1, whole: false }]);
  });

  test(`${side} reading: what an older archive handed over is read with the rest, in files of its own, and a key that both have opens what came from its own source`, async () => {
    const { reading, bring, clock } = open();
    const line = (uuid: string, more: object = {}) => JSON.stringify({ kind: 'line', program: 'Claude Code', conversation: 'returns', words: JSON.stringify({ uuid }), ...more });
    const older = (id: string, text: string, more: object = {}) => bring(id, { source: 'older', place: '["cabinet","conversation/returns"]', text, ...more });
    await older('line/1', line('one'), { names: ['c-1'] });
    await bring('one');
    clock.set('2026-12-15T09:30:00.000Z');
    await older('line/2', line('two'));
    assert.deepEqual([await reading.files(HALDEN), await reading.unread(HALDEN)], [{ '2026-12-14.1': 2, 'older/2026-12-14.1': 3 }, []]);
    const kept = await reading.kept(HALDEN, [3, 2, 1]);
    assert.deepEqual(kept.map(({ number, file }) => [number, file]), [[3, 'older/2026-12-14.1'], [2, '2026-12-14.1'], [1, 'older/2026-12-14.1']]);
    const [two, own, one] = kept;
    assert.deepEqual([one!.key, one!.within, two!.within], [own!.key, own!.within, own!.within]);
    assert.deepEqual([await reading.opened(HALDEN, own!.key), await reading.opened(HALDEN, 'c-1'), await reading.opened(HALDEN, two!.key)], [{ number: 2, whole: false }, { number: 1, whole: false }, { number: 3, whole: false }]);
    assert.deepEqual((await reading.pieces(HALDEN, kept)).map((piece) => 'text' in piece && [piece.number, piece.id]).toSorted(), [[1, 'line/1'], [2, 'one'], [3, 'line/2']]);
    assert.deepEqual([await reading.next(HALDEN, 'older/2026-12-14.1', 1), await reading.next(HALDEN, '2026-12-14.1', 2)], [{ number: 3, came: '2026-12-15T09:30:00.000Z' }, undefined]);
    assert.deepEqual([await reading.cameBefore(HALDEN, 3), await reading.cameFrom(HALDEN, 'mill')], ['2026-12-15T08:30:00.000Z', '2026-12-15T09:30:00.000Z']);
    assert.deepEqual([await reading.opened(STUDIO, 'c-1'), await reading.kept(STUDIO, [1, 3]), await reading.files(STUDIO)], [undefined, [], {}]);
  });

  test(`${side} reading: nothing of another area is there, by its key, its name or its number`, async () => {
    const { reading, bring } = open();
    await bring('one', { names: ['old/1'] });
    const [one] = await reading.kept(HALDEN, [1]);
    assert.deepEqual([await reading.opened(STUDIO, one!.key), await reading.opened(STUDIO, one!.within!), await reading.opened(STUDIO, 'old/1'), await reading.kept(STUDIO, [1]), await reading.files(STUDIO), await reading.cameFrom(STUDIO, 'mill')], [undefined, undefined, undefined, [], {}, undefined]);
  });

  test(`${side} reading: a conversation that went on in another area is elsewhere, and one that nobody knows is not`, async () => {
    const { reading, bring } = open();
    await bring('one');
    await bring('two', { area: 'Studio' });
    await bring('three', { area: 'Halden', place: 'audit' });
    const of = (...places: string[]) => places.map((place) => ({ source: 'claude-code', place }));
    const elsewhere = (leave: typeof HALDEN, all: ReturnType<typeof of>, computer = 'mill') => reading.isElsewhere(leave, computer, all);
    assert.deepEqual([await elsewhere(HALDEN, of('returns')), await elsewhere(STUDIO, of('returns')), await elsewhere(HALDEN, of('nobody', 'audit')), await elsewhere(HALDEN, of('nobody', 'returns', 'audit')), await elsewhere(HALDEN, of('nobody'))], [true, false, false, true, false]);
    assert.equal(await elsewhere(HALDEN, of('returns'), 'kestrel'), false, 'whoever did not bring it hears nothing of it');
  });

  test(`${side} reading: pieces come as they were taken, also out of a packed file, and one that cannot be read by its number alone`, async () => {
    const { reading, bring, pack, spoil } = open();
    for (const id of ['one', 'two', 'three']) await bring(id, { said: '2026-12-01T09:00:00Z' });
    const all = async () => Promise.all([1, 2, 3].map((number) => pieceOf(reading, number)));
    const texts = ['After the audit, one.', 'After the audit, two.', 'After the audit, three.'];
    assert.deepEqual(await all(), texts);
    assert.equal(await pack('2026-12-23T09:00:00.000Z'), true);
    assert.deepEqual(await all(), texts);
    const both = await reading.pieces(HALDEN, (await reading.kept(HALDEN, [3, 1])));
    assert.deepEqual(both.map(({ number }) => number).toSorted(), [1, 3]);
    spoil();
    assert.deepEqual(await all(), [true, true, true]);
  });

  test(`${side} reading: a file that cannot be read and is noted no more is named, and one that a writer has just begun is not`, async () => {
    const { reading, bring, register, spoil } = open();
    await bring('one', { said: '2026-12-01T09:00:00Z' });
    assert.deepEqual(await reading.unread(HALDEN), []);
    const [name] = Object.keys(await reading.files(HALDEN)) as [string];
    // The pieces stand there, and the register not yet.
    await register.clear(signOf('Halden'));
    assert.deepEqual(await reading.unread(HALDEN), []);
    spoil();
    assert.deepEqual([await reading.unread(HALDEN), await reading.unread(STUDIO)], [[name], []]);
  });

  test(`${side} reading: nobody knows how far the files go when the register is gone, or while it is made again`, async () => {
    const { reading, bring, register, loseRegister } = open();
    await bring('one');
    const [name, number] = Object.entries(await reading.files(HALDEN))[0]! as [string, number];
    const again = (isMore: boolean) => register.add(signOf('Halden'), [{ sum: 'one', number, file: name }], [{ number, file: name, came: '2026-12-15T08:30:00.000Z', computer: 'mill', key: 'ha-one' }], isMore);
    await register.clear(signOf('Halden'));
    assert.equal(await reading.files(HALDEN), 'unknown');
    await again(true);
    assert.equal(await reading.files(HALDEN), 'unknown');
    await again(false);
    assert.deepEqual(await reading.files(HALDEN), { [name]: number });
    loseRegister();
    assert.equal(await reading.files(HALDEN), 'unknown');
  });

  test(`${side} reading: a register of an older archive that is gone or being made says nothing against that of the area`, async () => {
    const { reading, bring, register } = open();
    await bring('one');
    await bring('line/1', { source: 'older', place: '["cabinet","line/1"]', text: '{"kind":"line"}' });
    const older = `${signOf('Halden')}/older`;
    const far = { '2026-12-14.1': 1, 'older/2026-12-14.1': Infinity };
    await register.clear(older);
    const gone = await reading.files(HALDEN);
    await register.add(older, [{ sum: 'two', number: 2, file: '2026-12-14.1' }], [{ number: 2, file: '2026-12-14.1', came: '2026-12-15T08:30:00.000Z', computer: 'mill', key: 'ha-two' }], true);
    assert.deepEqual([gone, await reading.files(HALDEN), await reading.unread(HALDEN)], [far, far, []]);
  });
}

test('simulated and real reading: how large the smaller form of a file is, where only that stands, and never of one that is kept apart', async () => {
  const bytes = Buffer.from('The plan of the hall, as it was.');
  const less = Buffer.from('The plan.');
  const sum = createHash('sha256').update(bytes).digest('hex');
  const one = { sum, size: bytes.length, from: 0, bytes };
  const own = createHash('sha256').update(less).digest('hex');
  const folder = mkdtempSync(join(tmpdir(), 'reading-smaller-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const disk = emptyDisk();
  const sides = [
    { files: filesOn(disk), reading: readingOn(disk), made: (area: string) => { (disk.halves ??= new Map()).set(`${area} ${sum}`, { sum: own, bytes: less }); } },
    { files: attachmentsIn(folder), reading: readingIn(folder, pickedFrom, isSound), made: (area: string) => writeFileSync(join(folder, 'areas', area, 'files', `${sum}.new`), less) },
  ];
  const area = signOf('Halden');
  for (const { files, reading, made } of sides) {
    const size = () => reading.smaller(HALDEN, '2026-12-14.1', sum);
    await files.put(area, one);
    const before = await size();
    made(area);
    await files.swap(area, sum);
    assert.deepEqual([before, await size(), await reading.smaller(STUDIO, '2026-12-14.1', sum), await reading.smaller(HALDEN, 'older/2026-12-14.1', sum)], [undefined, less.length, undefined, undefined]);
    await files.setApart(area, sum);
    assert.equal(await size(), undefined);
  }
});

contract('simulated', () => {
  const disk = emptyDisk();
  const records = recordsOn(disk);
  return { ports: { records, files: filesOn(disk), register: registerOn(disk), places: placesOn(disk) }, reading: readingOn(disk), pack: records.tidy, spoil: () => { for (const parts of disk.areas.values()) for (const part of parts) part.damaged = 'whole'; }, loseRegister: () => { disk.registers.clear(); } };
});

const scratch = mkdtempSync(join(tmpdir(), 'reading-'));
const opened: { close(): void }[] = [];
after(() => {
  for (const one of opened) one.close();
  rmSync(scratch, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const ports = { records: recordsIn(folder), register: registersIn(folder), places: placesIn(folder) };
  opened.push(...Object.values(ports));
  const of = (path: string) => join(folder, 'areas', signOf('Halden'), path);
  return {
    ports: { ...ports, files: attachmentsIn(folder) }, reading: readingIn(folder, pickedFrom, isSound), pack: ports.records.tidy,
    spoil: () => {
      mkdirSync(dirname(of('records/x')), { recursive: true });
      for (const end of ['-wal', '-shm']) rmSync(of(`records/2026-11-30.1.sqlite${end}`), { force: true });
      writeFileSync(of('records/2026-11-30.1.sqlite'), 'no database, but long enough to be read as the head of one.'.repeat(4));
    },
    loseRegister: () => {
      ports.register.close();
      for (const end of ['', '-wal', '-shm']) rmSync(of(`register.sqlite${end}`), { force: true });
    },
  };
});

test('real reading: a register that it finds damaged is reported, for the writer to read through at its next start', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'reading-damaged-'));
  after(() => rmSync(folder, { recursive: true, force: true }));
  const path = `${folder}/areas/${signOf('Halden')}/register.sqlite`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, 'no database '.repeat(400));
  await assert.rejects(readingIn(folder, pickedFrom, isSound).files(HALDEN));
  assert.equal(existsSync(`${path}.damaged`), true);
});
