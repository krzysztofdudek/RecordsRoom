import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { newFileOn } from '../../../../sim/ports/asker/asking/new-file.ts';
import { newFileHere } from '../../../../src/asker/asking/adapters/new-file/disk.ts';
import type { NewFile } from '../../../../src/asker/asking/ports/new-file.ts';

/** `make` gives the port, the way to a name, and what stands there. */
function contract(side: string, make: () => { file: NewFile; at(name: string): string; has(name: string): string | undefined }) {
  test(`${side} new file: what is put stands there in its order, and what stood there already is not touched`, async () => {
    const { file, at, has } = make();
    const made = await file.make(at('plan'));
    assert.ok(typeof made === 'object');
    assert.deepEqual([await made.put(Buffer.from('the new ')), await made.put(Buffer.from('doors'))], [true, true]);
    await made.end(true);
    assert.deepEqual([has('plan'), await file.make(at('plan')), has('plan')], ['the new doors', 'there', 'the new doors']);
  });
  test(`${side} new file: one that did not become whole is gone, and where there is no folder there is no file`, async () => {
    const { file, at, has } = make();
    const made = await file.make(at('half'));
    assert.ok(typeof made === 'object');
    await made.put(Buffer.from('the'));
    await made.end(false);
    assert.deepEqual([has('half'), await file.make(at('nowhere/plan'))], [undefined, 'no folder']);
  });
}
contract('simulated', () => {
  const files: Record<string, Uint8Array> = {};
  return { file: newFileOn(files), at: (name) => name, has: (name) => files[name] && Buffer.from(files[name]).toString() };
});

const scratch = mkdtempSync(join(tmpdir(), 'new-file-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'one-'));
  return { file: newFileHere(), at: (name) => join(folder, name), has: (name) => existsSync(join(folder, name)) ? readFileSync(join(folder, name), 'utf8') : undefined };
});
test('real new file: only this account reads it, and none is made below another file', async () => {
  const made = await newFileHere().make(join(scratch, 'own'));
  assert.ok(typeof made === 'object');
  await made.end(true);
  assert.equal(statSync(join(scratch, 'own')).mode & 0o777, 0o600);
  writeFileSync(join(scratch, 'file'), '');
  assert.equal(await newFileHere().make(join(scratch, 'file/more')), 'no folder');
});
