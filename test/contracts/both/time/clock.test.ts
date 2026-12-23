import assert from 'node:assert/strict';
import test from 'node:test';
import { movedClock } from '../../../../sim/ports/both/time/clock.ts';
import { systemClock } from '../../../../src/both/time/adapters/clock/system.ts';
import type { Clock } from '../../../../src/both/time/ports/clock.ts';

function contract(side: string, make: () => Clock) {
  test(`${side} clock: says a moment in UTC`, () => {
    assert.match(make().now(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
}
contract('simulated', () => movedClock({ now: '2026-12-15T08:30:00.000Z' }));
contract('real', () => systemClock);
