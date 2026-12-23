import assert from 'node:assert/strict';
import test from 'node:test';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { systemClock } from '../../../../src/both/time/adapters/clock/system.ts';
import type { Clock } from '../../../../src/both/time/ports/clock.ts';

/** `pass` lets the time go by where it does not by itself. */
function contract(side: string, make: () => { clock: Clock; pass(): void }) {
  test(`${side} clock: says a moment in UTC`, () => {
    assert.match(make().clock.now(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
  test(`${side} clock: calls in the order of time, and not once a call was taken back`, async () => {
    const { clock, pass } = make();
    const called: string[] = [];
    await new Promise<void>((done) => {
      clock.later(3, () => { called.push('third'); done(); });
      clock.later(1, () => called.push('taken back'))();
      clock.later(2, () => called.push('second'));
      clock.later(1, () => called.push('first'));
      pass();
    });
    assert.deepEqual(called, ['first', 'second', 'third']);
  });
}
contract('simulated', () => {
  const time = movedTime();
  return { clock: time.clock('2026-12-15T08:30:00.000Z'), pass: () => { void time.pass(3); } };
});
contract('real', () => ({ clock: systemClock, pass: () => {} }));
