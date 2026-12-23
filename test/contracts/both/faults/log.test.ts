import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { keptLog } from '../../../../sim/ports/both/faults/log.ts';
import { stderrLog } from '../../../../src/both/faults/adapters/log/stderr.ts';
import type { Log } from '../../../../src/both/faults/ports/log.ts';

function contract(side: string, make: (t: TestContext, lines: string[]) => Log) {
  test(`${side} log: writes a line with its numbers`, (t) => {
    const lines: string[] = [];
    const log = make(t, lines);
    log.say('started', 7373);
    log.say('a helper ended');
    assert.deepEqual(lines, ['started 7373', 'a helper ended']);
  });
}
contract('simulated', (_t, lines) => keptLog(lines));
contract('real', (t, lines) => { t.mock.method(console, 'error', (line: string) => { lines.push(line); }); return stderrLog; });
