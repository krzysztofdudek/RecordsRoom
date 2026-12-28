import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { computersOn } from '../../../../sim/ports/store/state/computers.ts';
import { computersIn } from '../../../../src/store/state/adapters/computers/file.ts';
import type { Computers } from '../../../../src/store/state/offers.ts';

const AT = '2026-12-15T08:30:00.000Z';
const LATER = '2026-12-15T08:35:00.000Z';

/** `open` is a writer's start on the same disk. */
function contract(side: string, make: () => () => Computers) {
  test(`${side} computers: what each one reported last is known again after a start, and the word before is gone`, async () => {
    const open = make();
    const first = open();
    assert.deepEqual(await first.all(), {});
    await first.note('kestrel', { at: AT, areas: { Halden: { upTo: AT, waits: 2 } }, t3: { changed: true, since: AT } });
    await first.note('mill', { areas: {}, refused: true });
    await first.note('kestrel', { at: LATER, areas: { Halden: { upTo: LATER, waits: 0 }, Studio: { waits: 1 } } });
    assert.deepEqual(await open().all(), { kestrel: { at: LATER, areas: { Halden: { upTo: LATER, waits: 0 }, Studio: { waits: 1 } } }, mill: { areas: {}, refused: true } });
  });
}

contract('simulated', () => {
  const disk = { computers: {} };
  return () => computersOn(disk);
});

const scratch = mkdtempSync(join(tmpdir(), 'computers-'));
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
    const computers = computersIn(folder);
    opened.push(computers);
    return computers;
  };
});
