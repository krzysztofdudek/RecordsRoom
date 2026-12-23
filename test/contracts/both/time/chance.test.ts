import assert from 'node:assert/strict';
import test from 'node:test';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { systemChance } from '../../../../src/both/time/adapters/chance/system.ts';
import type { Chance } from '../../../../src/both/time/ports/chance.ts';

function contract(side: string, make: () => Chance) {
  test(`${side} chance: gives as many bytes as asked, others each time`, () => {
    const chance = make();
    const [first, second] = [chance.bytes(40), chance.bytes(40)];
    assert.equal(first.length, 40);
    assert.notDeepEqual(first, second);
    assert.notDeepEqual(first.subarray(0, 8), first.subarray(32));
  });
}
contract('simulated', () => seededChance('7'));
contract('real', () => systemChance);

test('simulated chance: the same seed gives the same bytes again, another seed others', () => {
  assert.deepEqual(seededChance('7').bytes(40), seededChance('7').bytes(40));
  assert.notDeepEqual(seededChance('7').bytes(40), seededChance('8').bytes(40));
});
