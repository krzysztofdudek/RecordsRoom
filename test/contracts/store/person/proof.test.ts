import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { proofOn } from '../../../../sim/ports/store/person/proof.ts';
import type { Clock } from '../../../../src/both/time/offers.ts';
import { passphraseIn } from '../../../../src/store/person/adapters/proof/passphrase.ts';
import type { Proof } from '../../../../src/store/person/offers.ts';

const AT = '2026-12-15T08:30:00.000Z';
const MINUTE = 60_000;

/** `open` is a writer's start on the same disk. */
function contract(side: string, make: () => (clock: Clock) => Proof) {
  test(`${side} proof: nothing proves it before the first day, then the chosen one alone, also after a start, and one text for the same signs`, async () => {
    const { clock } = movedTime();
    const open = make();
    const first = open(clock(AT));
    assert.equal(await first.chosen(), undefined);
    assert.equal(await first.of('harbor', 'crate'), 'no');
    // The same signs, once as one sign with its mark and once as two.
    await first.choose('caf\u00e9 on the quay');
    const again = open(clock(AT));
    assert.deepEqual(await again.chosen(), { at: AT, isAnew: false });
    assert.deepEqual([await again.of('harbor', 'cafe\u0301 on the quay'), await again.of('harbor', 'cafe on the quay')], ['yes', 'no']);
    await again.choose('a new one');
    assert.deepEqual([await again.chosen(), await again.of('harbor', 'a new one'), await again.of('harbor', 'caf\u00e9 on the quay')], [{ at: AT, isAnew: true }, 'yes', 'no']);
  });
  test(`${side} proof: after five wrong ones that computer alone waits, by the time that passes and not by the clock`, async () => {
    const { clock, pass } = movedTime();
    const here = clock(AT);
    const proof = make()(here);
    await proof.choose('crate');
    // At once, so that none is looked at before the others were counted.
    const said = await Promise.all(Array.from({ length: 6 }, () => proof.of('kestrel', 'wrong')));
    const until = '2026-12-15T08:45:00.000Z';
    assert.deepEqual(said, ['no', 'no', 'no', 'no', 'no', { until }]);
    assert.deepEqual([await proof.of('kestrel', 'crate'), await proof.of('harbor', 'crate')], [{ until }, 'yes']);
    here.set('2026-12-16T08:30:00.000Z');
    await pass(14 * MINUTE);
    assert.deepEqual(await proof.of('kestrel', 'crate'), { until });
    await pass(MINUTE);
    assert.equal(await proof.of('kestrel', 'crate'), 'yes');
  });
  test(`${side} proof: the wrong ones count over a start, a right one takes them away, and who has to wait does so after a start too`, async () => {
    const open = make();
    const wrong = async (proof: Proof, times: number) => { for (let n = 0; n < times; n++) assert.equal(await proof.of('kestrel', 'wrong'), 'no'); };
    const first = open(movedTime().clock(AT));
    await first.choose('crate');
    await wrong(first, 1);
    assert.equal(await first.of('kestrel', 'crate'), 'yes');
    await wrong(first, 4);
    await wrong(open(movedTime().clock(AT)), 1);
    // A start tells nobody how much time has passed, so the wait begins anew.
    const { clock, pass } = movedTime();
    const last = open(clock('2026-12-15T08:40:00.000Z'));
    assert.deepEqual([await last.of('kestrel', 'crate'), await last.of('harbor', 'crate')], [{ until: '2026-12-15T08:55:00.000Z' }, 'yes']);
    await pass(15 * MINUTE);
    assert.equal(await last.of('kestrel', 'crate'), 'yes');
  });
}

contract('simulated', () => {
  const disk = {};
  return (clock) => proofOn(disk, clock);
});

const scratch = mkdtempSync(join(tmpdir(), 'proof-'));
const opened: { close(): void }[] = [];
const shut = () => { for (const one of opened.splice(0)) one.close(); };
after(() => {
  shut();
  rmSync(scratch, { recursive: true, force: true });
});
const real = () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const open = (clock: Clock) => {
    shut();
    const proof = passphraseIn(folder, clock, seededChance('proof'));
    opened.push(proof);
    return proof;
  };
  return { folder, open };
};
contract('real', () => real().open);

test('real proof: the file holds a slow checksum and never the passphrase', async () => {
  const { folder, open } = real();
  await open(movedTime().clock(AT)).choose('crate on the quay');
  shut();
  assert.equal(readFileSync(join(folder, 'orders.sqlite')).includes('crate on the quay'), false);
  const file = new DatabaseSync(join(folder, 'orders.sqlite'), { readOnly: true });
  const { cost } = file.prepare('select cost from passphrase').get() as { cost: string };
  file.close();
  const [N = 0, r = 0] = cost.split(' ').map(Number);
  assert.ok(N >= 2 ** 17 && r >= 8, cost);
});
