import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { callerWith } from '../../../../sim/ports/asker/asking/caller.ts';
import { callerOf } from '../../../../src/asker/asking/adapters/caller/programs-above.ts';
import type { Caller } from '../../../../src/asker/asking/offers.ts';

type Who = Awaited<ReturnType<Caller['who']>>;
const [THREAD, SESSION] = [{ source: 't3', place: 'one' }, { source: 'claude-code', place: 'returns' }];
const NAMED: Who = { conversations: [THREAD, SESSION] };

/** `make` gives who types: an agent whose program names the conversation, one whose program does not, or nobody's program. */
function contract(side: string, make: (who: Who) => Promise<Caller>) {
  test(`${side} caller: tells the names of an agent's conversation, an agent that names none, and a terminal without one`, async () => {
    const said = [];
    for (const who of [NAMED, 'an agent', "nobody's"] as const) said.push(await (await make(who)).who());
    assert.deepEqual(said, [NAMED, 'an agent', "nobody's"]);
  });
}
contract('simulated', async (who) => callerWith(who));

const scratch = mkdtempSync(join(tmpdir(), 'caller-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const agent = join(scratch, 'claude');
symlinkSync('/bin/sh', agent);
/** The number of a program that runs below one with an agent's name, until the test is over. */
const belowAnAgent = async () => {
  const above = spawn(agent, ['-c', "/bin/sh -c 'echo $$; exec cat'; :"], { stdio: ['pipe', 'pipe', 'ignore'] });
  after(() => { above.stdin.end(); });
  const [said] = await once(above.stdout.setEncoding('utf8'), 'data') as [string];
  return Number(said);
};
contract('real', async (who) => {
  if (who === 'an agent') return callerOf({}, await belowAnAgent());
  // Nothing stands above the first program of a computer.
  return who === "nobody's" ? callerOf({}, 1) : callerOf({ T3CODE_THREAD_ID: 'one', CLAUDE_CODE_SESSION_ID: 'returns' }, 1);
});
test('one of the two names is enough, an empty one is none, and what Claude Code starts without a name is an agent\'s', async () => {
  const who = (told: Record<string, string>) => callerOf(told, 1).who();
  assert.deepEqual([await who({ T3CODE_THREAD_ID: 'one' }), await who({ CLAUDE_CODE_SESSION_ID: 'returns', T3CODE_THREAD_ID: '' }), await who({ CLAUDECODE: '1' })], [{ conversations: [THREAD] }, { conversations: [SESSION] }, 'an agent']);
});
