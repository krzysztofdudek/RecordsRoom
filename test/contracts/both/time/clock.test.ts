import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { systemClock } from '../../../../src/both/time/adapters/clock/system.ts';
import type { Clock } from '../../../../src/both/time/ports/clock.ts';

type Side = { clock: Clock; pass(): unknown };

/** `pass` lets 3 ms go by. The real clock's timers are moved by hand too: against the computer's time the order in which the calls are made would race their times. */
function contract(side: string, make: (t: TestContext) => Side) {
  test(`${side} clock: says a moment in UTC`, (t) => {
    assert.match(make(t).clock.now(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
  test(`${side} clock: calls in the order of time, and not once a call was taken back`, async (t) => {
    const { clock, pass } = make(t);
    const called: string[] = [];
    clock.later(3, () => called.push('third'));
    clock.later(1, () => called.push('taken back'))();
    clock.later(2, () => called.push('second'));
    clock.later(1, () => called.push('first'));
    await pass();
    assert.deepEqual(called, ['first', 'second', 'third']);
  });
}
contract('simulated', () => {
  const time = movedTime();
  return { clock: time.clock('2026-12-15T08:30:00.000Z'), pass: () => time.pass(3) };
});
contract('real', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return { clock: systemClock, pass: () => t.mock.timers.tick(3) };
});

test('simulated clock: what came due while all slept comes once they are awake, and no clock goes back for it', async () => {
  const time = movedTime();
  const clock = time.clock('2026-12-15T08:30:00.000Z');
  const called: string[] = [];
  clock.later(2, () => called.push(`second ${clock.now()}`));
  clock.later(1, () => called.push(`first ${clock.now()}`));
  time.skip(5);
  assert.deepEqual([called, clock.now()], [[], '2026-12-15T08:30:00.005Z']);
  await time.pass(1);
  assert.deepEqual([called, clock.now()], [['first 2026-12-15T08:30:00.005Z', 'second 2026-12-15T08:30:00.005Z'], '2026-12-15T08:30:00.006Z']);
});

/** The later call is also set later, so no stall can turn the two around. */
test('real clock: calls by itself, when nobody moves the time', async () => {
  const called: string[] = [];
  await new Promise<void>((done) => {
    systemClock.later(1, () => called.push('first'));
    systemClock.later(2, () => { called.push('second'); done(); });
  });
  assert.deepEqual(called, ['first', 'second']);
});
