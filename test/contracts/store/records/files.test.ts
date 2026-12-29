import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { emptyDisk } from '../../../../sim/ports/store/records/records.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import type { Files } from '../../../../src/store/records/ports/files.ts';

const WHOLE = Buffer.from('The scanners land on 18 January.');
const sum = createHash('sha256').update(WHOLE).digest('hex');
const part = (from: number, to: number, more: object = {}) => ({ sum, size: WHOLE.length, from, bytes: WHOLE.subarray(from, to), ...more });

/** `open` is a writer's start on the same disk. `left`: a writer was stopped once all of these had come, before it looked at them. */
function contract(side: string, make: () => { open(): Files; left(area: string, bytes: Uint8Array): void }) {
  test(`${side} files: a file that comes in parts is there with its last one, in its area alone, also when the writer starts in between`, async () => {
    const at = make();
    assert.equal(await at.open().put('a1', part(0, 10)), 10);
    assert.deepEqual([await at.open().has('a1', sum), await at.open().put('a1', part(0, 0))], [false, 10]);
    assert.equal(await at.open().put('a1', part(10, 99)), WHOLE.length);
    const again = at.open();
    assert.deepEqual([await again.has('a1', sum), await again.has('a2', sum), await again.put('a1', part(0, 10))], [true, false, WHOLE.length]);
  });
  test(`${side} files: a part that does not begin where the others end is not put there, and neither is one that is too long`, async () => {
    const files = make().open();
    await files.put('a1', part(0, 10));
    assert.deepEqual([await files.put('a1', part(0, 10)), await files.put('a1', part(20, 99)), await files.put('a1', part(10, 99, { size: 12 }))], [10, 10, 10]);
    assert.equal(await files.put('a1', part(10, 99)), WHOLE.length);
  });
  test(`${side} files: bytes that do not give the checksum are thrown away, and it can come again`, async () => {
    const files = make().open();
    assert.deepEqual([await files.put('a1', part(0, 99, { bytes: Buffer.from('The scanners land on 11 January.') })), await files.has('a1', sum)], [0, false]);
    assert.deepEqual([await files.put('a1', part(0, 99)), await files.has('a1', sum)], [WHOLE.length, true]);
  });
  test(`${side} files: when a writer was stopped with all of a file there, the next one looks at it, and it is there or comes again`, async () => {
    const { open, left } = make();
    left('a1', WHOLE);
    const files = open();
    assert.equal(await files.has('a1', sum), false);
    assert.deepEqual([await files.put('a1', part(0, 0)), await files.has('a1', sum)], [WHOLE.length, true]);
    left('a2', Buffer.from('The scanners land on 11 January.'));
    assert.deepEqual([await files.put('a2', part(0, 0)), await files.has('a2', sum)], [0, false]);
    assert.deepEqual([await files.put('a2', part(0, 99)), await files.has('a2', sum)], [WHOLE.length, true]);
  });
  test(`${side} files: one that has to be kept apart is, whatever stands in it, and of an older archive too`, async () => {
    const files = make().open();
    for (const area of ['a1', 'a1/older']) {
      assert.deepEqual([await files.put(area, part(0, 10, { apart: true })), await files.put(area, part(10, 99, { apart: true }))], [10, WHOLE.length]);
      assert.deepEqual([await files.has(area, sum), await files.has(`${area}/apart`, sum)], [false, true]);
    }
  });
  test(`${side} files: one that stands in the area goes apart when somebody says so, or when it comes again to be kept apart`, async () => {
    for (const again of [true, false]) {
      const { open } = make();
      await open().put('a1/older', part(0, 99));
      if (again) assert.equal(await open().put('a1/older', part(0, 0, { apart: true })), WHOLE.length);
      else await open().setApart('a1/older', sum);
      assert.deepEqual([await open().has('a1/older', sum), await open().has('a1/older/apart', sum), await open().put('a1/older', part(0, 0))], [false, true, WHOLE.length]);
    }
  });
  test(`${side} files: a part of one is read where it lies, an area gives none that is kept apart, and what is kept apart may name one of the area`, async () => {
    const files = make().open();
    await files.put('a1/older', part(0, 99));
    const read = async (area: string, ...more: [number, number]) => { const its = await files.read(area, sum, ...more); return its && Buffer.from(its).toString(); };
    assert.deepEqual([await read('a1/older', 4, 8), await read('a1/older', 24, 99), await read('a1/older/apart', 0, 3), await read('a2/older', 0, 3)], ['scanners', 'January.', 'The', undefined]);
    await files.setApart('a1/older', sum);
    assert.deepEqual([await read('a1/older', 0, 3), await read('a1/older/apart', 0, 3)], [undefined, 'The']);
  });
  test(`${side} files: an empty file is one too`, async () => {
    const files = make().open();
    const none = createHash('sha256').digest('hex');
    assert.deepEqual([await files.put('a1', { sum: none, size: 0, from: 0, bytes: new Uint8Array() }), await files.has('a1', none)], [0, true]);
  });
  test(`${side} files: one with the ID number of a person stays apart, wherever the number stands in it and however its parts were cut, and whoever brings it hears nothing of that`, async () => {
    const STEP = 1024 * 1024;
    const before = (length: number) => `${'Shelf after shelf. '.repeat(length / 19 + 1).slice(0, length - 1)} `;
    for (const [text, cut] of [['Lena, 44051401359', 9], [`${before(STEP - 5)}44051401359 it is`, STEP - 3], [`PESEL: ${before(2 * STEP)}4 4 0 5 1 4 0 1 3 5 9`, 100]] as const) {
      const files = make().open();
      const bytes = Buffer.from(text);
      const one = { sum: createHash('sha256').update(bytes).digest('hex'), size: bytes.length };
      assert.equal(await files.put('a1', { ...one, from: 0, bytes: bytes.subarray(0, cut) }), cut);
      assert.equal(await files.put('a1', { ...one, from: cut, bytes: bytes.subarray(cut) }), bytes.length);
      assert.deepEqual([await files.has('a1', one.sum), await files.has('a1/apart', one.sum), await files.put('a1', { ...one, from: 0, bytes })], [false, true, bytes.length]);
    }
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  return { open: () => filesOn(disk), left: (area, bytes) => { disk.files.set(`${area}/apart ${sum}`, { bytes, whole: false }); } };
});

const scratch = mkdtempSync(join(tmpdir(), 'files-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  return {
    open: () => attachmentsIn(folder),
    left: (area, bytes) => {
      mkdirSync(join(folder, 'areas', area, 'apart/files'), { recursive: true });
      writeFileSync(join(folder, 'areas', area, 'apart/files', `${sum}.part`), bytes);
    },
  };
});

test('real files: only the owner reads one, and it stands under its checksum as it came', async () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  await attachmentsIn(folder).put('a1', part(0, 99));
  const its = join(folder, 'areas/a1/files');
  assert.deepEqual([readdirSync(its), readFileSync(join(its, sum)), statSync(join(its, sum)).mode & 0o777, statSync(its).mode & 0o777], [[sum], WHOLE, 0o600, 0o700]);
  assert.deepEqual(readdirSync(join(folder, 'areas/a1/apart/files')), []);
});
