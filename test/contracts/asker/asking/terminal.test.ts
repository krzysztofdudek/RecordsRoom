import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { terminalWith } from '../../../../sim/ports/asker/asking/terminal.ts';
import { terminalHere } from '../../../../src/asker/asking/adapters/terminal/tty.ts';
import type { Terminal } from '../../../../src/asker/asking/offers.ts';

type Window = { answers: (string | null)[]; shown: string };

/** `sits` shows a line, asks twice, and gives what came of it, with all that stood in the window. `none` is one whose input is no window, as that of a test. */
function contract(side: string, none: () => Terminal, sits: (typed: string[]) => Promise<Window>) {
  test(`${side} terminal: it knows when nobody can type`, () => assert.equal(none().isThere(), false));
  test(`${side} terminal: a line that is typed comes back whole and is not shown, and whoever leaves has typed nothing`, async () => {
    const { answers, shown } = await sits(['caf\u00e9 on the quay']);
    assert.deepEqual(answers, ['caf\u00e9 on the quay', null]);
    assert.deepEqual([shown.includes('This archive is new.'), shown.split('Passphrase:').length, shown.includes('quay')], [true, 3, false]);
  });
}

contract('simulated', () => terminalWith(undefined, []), async (typed) => {
  const shown: string[] = [];
  const terminal = terminalWith(typed, shown);
  terminal.shows(['This archive is new.']);
  const answers = [await terminal.asksHidden('Passphrase:'), await terminal.asksHidden('Passphrase:')].map((one) => one ?? null);
  return { answers, shown: shown.join('\n') };
});

const TTY = fileURLToPath(new URL('../../../../src/asker/asking/adapters/terminal/tty.ts', import.meta.url));
const SITS = `import { terminalHere } from ${JSON.stringify(TTY)};
const terminal = terminalHere();
terminal.shows(['This archive is new.']);
const answers = [];
for (let n = 0; n < 2; n++) answers.push(await terminal.asksHidden('Passphrase:') ?? null);
process.stdout.write('ANSWERS ' + Buffer.from(JSON.stringify(answers)).toString('hex') + ' ' + terminal.isThere() + '\\n');`;
const LEAVES = '\u0003';

/** `script` gives a program a window of its own, as a terminal does. */
contract('real', terminalHere, async (typed) => {
  const line = [process.execPath, '--input-type=module', '-e', SITS];
  const quoted = line.map((one) => `'${one.replaceAll("'", "'\\''")}'`).join(' ');
  // The one of macOS takes a pipe for its input, and Node gives a socket.
  const program = process.platform === 'linux' ? spawn('script', ['-qec', quoted, '/dev/null'], { stdio: ['pipe', 'pipe', 'inherit'] }) : spawn('sh', ['-c', `cat | script -q /dev/null ${quoted}`], { stdio: ['pipe', 'pipe', 'inherit'] });
  const keys = [...typed.map((one) => `${one}\r`), LEAVES];
  let shown = '';
  let asked = 0;
  program.stdout.setEncoding('utf8').on('data', (part: string) => {
    shown += part;
    for (const all = shown.split('Passphrase:').length - 1; asked < all; asked++) program.stdin.write(keys[asked] ?? LEAVES);
    if (shown.includes('ANSWERS')) program.stdin.end();
  });
  await once(program, 'close');
  const [, hex = '', isThere] = /ANSWERS ([0-9a-f]+) (\w+)/.exec(shown) ?? [];
  assert.equal(isThere, 'true');
  return { answers: JSON.parse(Buffer.from(hex, 'hex').toString()) as (string | null)[], shown: shown.replace(hex, '') };
});
