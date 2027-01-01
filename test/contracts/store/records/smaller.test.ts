import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { deflateSync, inflateSync as inflated } from 'node:zlib';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { emptyDisk } from '../../../../sim/ports/store/records/records.ts';
import { smallerOn } from '../../../../sim/ports/store/records/smaller.ts';
import { smallerIn } from '../../../../src/store/records/adapters/smaller/start.ts';
import { pngHead, pngParts, pointsOf } from '../../../../src/store/records/domain/png.ts';
import type { Said, Smaller } from '../../../../src/store/records/ports/smaller.ts';
import { chunk, head, joined, noise, png } from '../../../driver/png.ts';

const AREA = 'a1a1a1a1a1a1';
const PICTURE = png({ width: 64, height: 48 });
/** Large and of one colour, so that it is packed into next to nothing: a smaller form of it is not smaller. */
const FLAT = png({ width: 1024, height: 1024, colour: 0, depth: 1, rows: Array.from({ length: 1024 }, () => Buffer.alloc(128)) });
const sumOf = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

type Side = { open(memory?: boolean): Smaller; lay(bytes: Buffer): { area: string; sum: string }; made(sum: string): boolean; original(sum: string): boolean; ended(smaller: Smaller): Promise<Said> };

function contract(side: string, make: () => Side) {
  const job = (at: Side, bytes: Buffer, width: number, height: number) => ({ ...at.lay(bytes), width, height });

  test(`${side} smaller: it shows that it works, on a picture of its own`, async () => {
    const at = make();
    const smaller = at.open();
    assert.equal(smaller.start(), true);
    assert.equal(await at.ended(smaller), 'made');
  });
  test(`${side} smaller: the new file lies beside the original, which stays as it was until somebody puts it in its place`, async () => {
    const at = make();
    const smaller = at.open();
    const one = job(at, PICTURE, 64, 48);
    assert.equal(smaller.start(one), true);
    assert.deepEqual([smaller.start(), await at.ended(smaller), at.made(one.sum), at.original(one.sum)], [false, 'made', true, true]);
    smaller.drop();
    assert.deepEqual([at.made(one.sum), at.original(one.sum)], [false, true]);
  });
  test(`${side} smaller: one that would not become smaller stays, and leaves nothing behind`, async () => {
    const at = make();
    const smaller = at.open();
    const one = job(at, FLAT, 1024, 1024);
    smaller.start(one);
    assert.deepEqual([await at.ended(smaller), at.made(one.sum), at.original(one.sum)], ['not', false, true]);
  });
  test(`${side} smaller: without the memory nothing is begun`, async () => {
    const at = make();
    const smaller = at.open(false);
    assert.deepEqual([smaller.start(job(at, PICTURE, 64, 48)), smaller.start()], [false, false]);
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  return {
    open: (memory = true) => {
      if (!memory) disk.pictures = { short: true };
      return smallerOn(disk);
    },
    lay: (bytes) => {
      const sum = sumOf(bytes);
      // Noise compresses badly in either, so the simulated side only has to keep what is long.
      disk.files.set(`${AREA} ${sum}`, { bytes: bytes === FLAT ? bytes.subarray(0, 40) : bytes, whole: true });
      return { area: AREA, sum };
    },
    made: (sum) => disk.halves?.has(`${AREA} ${sum}`) === true,
    original: (sum) => disk.files.has(`${AREA} ${sum}`),
    ended: async (smaller) => smaller.ask(),
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'smaller-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
/** A side on real files. `program`: what is started in the place of ours. */
function real(program?: string): Side {
  const archive = mkdtempSync(join(scratch, 'archive-'));
  const folder = join(archive, 'areas', AREA, 'files');
  mkdirSync(folder, { recursive: true });
  const ends = new EventEmitter();
  return {
    open: (memory = true) => smallerIn(archive, movedTime().clock('2026-12-15T08:30:00.000Z'), { free: () => memory ? Infinity : 0, onEnd: () => ends.emit('end'), ...program ? { path: program } : {} }),
    lay: (bytes) => {
      const sum = sumOf(bytes);
      writeFileSync(join(folder, sum), bytes);
      return { area: AREA, sum };
    },
    made: (sum) => existsSync(join(folder, `${sum}.new`)),
    original: (sum) => existsSync(join(folder, sum)),
    ended: async (smaller) => {
      while (smaller.ask() === 'busy') await once(ends, 'end');
      return smaller.ask();
    },
  };
}
contract('real', () => real());

test('real smaller: the program may open nothing but the files of the release, write none, and start nothing', async () => {
  const at = real('test/driver/probe.ts');
  const smaller = at.open();
  smaller.start();
  assert.equal(await at.ended(smaller), 'made');
});

const rows = (bytes: Buffer) => {
  const at = real();
  const smaller = at.open();
  const parts = pngHead(bytes);
  const one = { ...at.lay(bytes), width: parts?.width ?? 64, height: parts?.height ?? 48 };
  smaller.start(one);
  return at.ended(smaller).then((said) => [said, at.original(one.sum), at.made(one.sum)]);
};
const inside = PICTURE.subarray(33, -12);
const STAYS: Record<string, Buffer> = {
  'is no PNG': Buffer.from(`GIF89a ${'.'.repeat(100)}`),
  'moves': joined(head(64, 48), chunk('acTL', Buffer.alloc(8)), inside, chunk('IEND')),
  'is interlaced': joined(head(64, 48, 8, 2, 1), inside, chunk('IEND')),
  'has a changed byte': Buffer.from(PICTURE.map((byte, at) => at === 200 ? byte ^ 1 : byte)),
  'ends too early': PICTURE.subarray(0, -30),
  'holds more behind its end': Buffer.concat([PICTURE, Buffer.from('more')]),
  'has fewer rows than its height': joined(head(64, 49), inside, chunk('IEND')),
  'has more rows than its height': joined(head(64, 47), inside, chunk('IEND')),
  'is packed with what zlib does not know': joined(head(64, 48), chunk('IDAT', Buffer.from('not packed at all')), chunk('IEND')),
  'is cut off in its packing': joined(head(64, 48), chunk('IDAT', deflateSync(Buffer.concat(noise(193, 48))).subarray(0, 100)), chunk('IEND')),
  'has a part of which nobody knows what it is': joined(head(64, 48), chunk('CgBI', Buffer.alloc(4)), inside, chunk('IEND')),
  'has too many points for a side': joined(head(16_384, 1), chunk('IDAT', deflateSync(Buffer.alloc(3 * 16_384 + 1))), chunk('IEND')),
  'has too many points': joined(head(8_000, 4_001), inside, chunk('IEND')),
};
for (const [how, bytes] of Object.entries(STAYS)) {
  test(`real smaller: one that ${how} stays as it came`, async () => {
    assert.deepEqual(await rows(bytes), ['not', true, false]);
  });
}

test('a PNG is read into its points, whatever its colours, its depth and its filters', () => {
  const read = (bytes: Buffer) => {
    const parts = pngParts(bytes)!;
    const into = pointsOf(parts);
    assert.equal(into.take(unpacked(parts.data)), true);
    return [...into.all()!];
  };
  const unpacked = (data: Uint8Array[]) => inflated(Buffer.concat(data));
  const two = (colour: number, depth: number, row: number[], extra: Buffer[] = []) => png({ width: 2, height: 2, colour, depth, rows: [Buffer.from(row), Buffer.from(row)], extra });
  const twice = (points: number[]) => [...points, ...points];
  for (const filter of [0, 1, 2, 3, 4]) {
    const row = [10, 20, 30, 40, 50, 60];
    assert.deepEqual(read(png({ width: 2, height: 2, rows: [Buffer.from(row), Buffer.from(row)], filter })), twice([10, 20, 30, 255, 40, 50, 60, 255]), `filter ${filter}`);
  }
  assert.deepEqual(read(two(6, 8, [1, 2, 3, 4, 5, 6, 7, 8])), twice([1, 2, 3, 4, 5, 6, 7, 8]));
  assert.deepEqual(read(two(4, 8, [9, 7, 8, 6])), twice([9, 9, 9, 7, 8, 8, 8, 6]));
  assert.deepEqual(read(two(0, 1, [0x80])), twice([255, 255, 255, 255, 0, 0, 0, 255]));
  assert.deepEqual(read(two(0, 16, [2, 1, 3, 9])), twice([2, 2, 2, 255, 3, 3, 3, 255]));
  assert.deepEqual(read(two(2, 8, [1, 2, 3, 4, 5, 6], [chunk('tRNS', Buffer.from([0, 1, 0, 2, 0, 3]))])), twice([1, 2, 3, 0, 4, 5, 6, 255]));
  assert.deepEqual(read(two(3, 4, [0x01], [chunk('PLTE', Buffer.from([1, 2, 3, 4, 5, 6])), chunk('tRNS', Buffer.from([7]))])), twice([1, 2, 3, 7, 4, 5, 6, 255]));
  const wrong = pngParts(two(3, 8, [0, 2], [chunk('PLTE', Buffer.from([1, 2, 3, 4, 5, 6]))]))!;
  assert.equal(pointsOf(wrong).take(unpacked(wrong.data)), false);
});
