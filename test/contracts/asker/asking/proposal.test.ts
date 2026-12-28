import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { proposalOn } from '../../../../sim/ports/asker/asking/proposal.ts';
import { proposalHere } from '../../../../src/asker/asking/adapters/proposal/file.ts';
import { LONGEST_PROPOSAL, type Proposal } from '../../../../src/asker/asking/ports/proposal.ts';

/** `make` lays down files by their names, and gives the port with the way to each. */
function contract(side: string, make: (files: Record<string, string>) => { proposal: Proposal; at(name: string): string }) {
  test(`${side} proposal: a file comes whole, up to a mebibyte, and none is missing`, async () => {
    const most = 'x'.repeat(LONGEST_PROPOSAL);
    const { proposal, at } = make({ small: '{"group":1,"area":"Caf\u00e9"}\n', most, more: `${most}x`, none: '' });
    assert.deepEqual([await proposal.read(at('small')), await proposal.read(at('none')), await proposal.read(at('more')), await proposal.read(at('other'))], [{ text: '{"group":1,"area":"Caf\u00e9"}\n' }, { text: '' }, 'too long', 'missing']);
    assert.deepEqual(await proposal.read(at('most')), { text: most });
  });
}
contract('simulated', (files) => ({ proposal: proposalOn(files), at: (name) => name }));

const scratch = mkdtempSync(join(tmpdir(), 'proposal-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
contract('real', (files) => {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(scratch, name), text);
  return { proposal: proposalHere(), at: (name) => join(scratch, name) };
});
test('a folder, a way through a file and a pipe that nobody writes into are no file', async () => {
  mkdirSync(join(scratch, 'folder'));
  writeFileSync(join(scratch, 'file'), '');
  execFileSync('mkfifo', [join(scratch, 'pipe')]);
  for (const name of ['folder', 'file/more', 'pipe']) assert.equal(await proposalHere().read(join(scratch, name)), 'missing', name);
});
