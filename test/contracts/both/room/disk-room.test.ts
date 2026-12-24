import assert from 'node:assert/strict';
import { statfsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { roomOn } from '../../../../sim/ports/both/room/disk-room.ts';
import { roomAt } from '../../../../src/both/room/adapters/disk-room/statfs.ts';
import type { DiskRoom } from '../../../../src/both/room/ports/disk-room.ts';

/** `size` is that of the whole disk, in bytes. */
function contract(side: string, make: () => { room: DiskRoom; size: number }) {
  test(`${side} disk-room: it says how many bytes are free, and never more than the disk has`, async () => {
    const { room, size } = make();
    const free = await room.free();
    assert.ok(Number.isInteger(free) && free > 0 && free <= size, `${free} of ${size}`);
  });
}
contract('simulated', () => ({ room: roomOn({ size: 5000, used: () => 700 }), size: 5000 }));
contract('real', () => {
  const { blocks, bsize } = statfsSync(tmpdir());
  return { room: roomAt(tmpdir()), size: blocks * bsize };
});

test('real disk-room: it counts in bytes, and leaves out what only the administrator may take', async () => {
  const { bavail, bsize } = statfsSync(tmpdir());
  const free = await roomAt(tmpdir()).free();
  // Others write to this disk meanwhile.
  assert.ok(free > bavail * bsize * 0.9 && free < bavail * bsize * 1.1);
});
