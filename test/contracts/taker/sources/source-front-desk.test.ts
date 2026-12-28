import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { frontDeskOf } from '../../../../sim/ports/taker/sources/source-front-desk.ts';
import type { Clock } from '../../../../src/both/time/offers.ts';
import { frontDeskAt } from '../../../../src/taker/sources/adapters/source-front-desk/command.ts';
import type { SourceFrontDesk } from '../../../../src/taker/sources/ports/source-front-desk.ts';

const SINCE = '2026-12-01T00:00:00Z';
const PRINTED = { form: 1, answers: [{ mark: '7/1', at: '2026-12-09T09:00:00Z', words: 'Po audycie, \u201ez\u0142oty\u201d.\u2028' }], keys: null, more: false };
/** What is there on a computer: nothing, a command that gives its answers, or one that refuses. */
type There = 'no command' | 'answers' | 'refuses';

function contract(side: string, make: (there: There) => { desk: SourceFrontDesk; asked(): string[] }) {
  test(`${side} source-front-desk: a computer without the command says that it is missing`, async () => {
    assert.equal(await make('no command').desk.answers(SINCE), 'missing');
  });
  test(`${side} source-front-desk: it gives what the command printed for that moment, every sign as it stands`, async () => {
    const { desk, asked } = make('answers');
    assert.deepEqual([await desk.answers(SINCE), asked()], [PRINTED, [SINCE]]);
  });
  test(`${side} source-front-desk: one that refuses gives nothing`, async () => {
    assert.equal(await make('refuses').desk.answers(SINCE), 'refused');
  });
}

contract('simulated', (there) => {
  const its = { asked: [] as string[], ...there === 'answers' ? { answers: PRINTED.answers, says: PRINTED } : there === 'refuses' ? { says: 'refused' } : {} };
  return { desk: frontDeskOf(its), asked: () => its.asked };
});

const folders: string[] = [];
after(() => { for (const folder of folders) rmSync(folder, { recursive: true, force: true }); });
/** No test waits for its minute. */
const CLOCK: Clock = { now: () => SINCE, later: () => () => {} };

contract('real', (there) => {
  const home = mkdtempSync(join(tmpdir(), 'front-desk-'));
  folders.push(home);
  const [command, asked] = [join(home, 'front-desk'), join(home, 'asked')];
  // It tells what it was given: its words, and the names in its environment.
  const body = there === 'refuses' ? 'echo "not yours"; exit 1' : `echo "$3" >> '${asked}'\ncat '${join(home, 'printed')}'`;
  writeFileSync(join(home, 'printed'), JSON.stringify(PRINTED));
  if (there !== 'no command') writeFileSync(command, `#!/bin/sh\n${body}\n`, { mode: 0o700 });
  return { desk: frontDeskAt([join(home, 'nowhere'), command], home, CLOCK), asked: () => readFileSync(asked, 'utf8').split('\n').filter(Boolean) };
});

test('real source-front-desk: the command gets the home of the person and the programs of the system, and no other name', async () => {
  const home = mkdtempSync(join(tmpdir(), 'front-desk-'));
  folders.push(home);
  const command = join(home, 'front-desk');
  writeFileSync(command, '#!/bin/sh\nprintf \'{"arguments":"%s","names":"%s"}\' "$*" "$(env | cut -d= -f1 | grep -vxE \'PWD|SHLVL|_|OLDPWD\' | sort | tr \'\\n\' \' \')"\n', { mode: 0o700 });
  assert.deepEqual(await frontDeskAt([command], home, CLOCK).answers(SINCE), { arguments: `answers --since ${SINCE} --json`, names: 'HOME PATH ' });
});
