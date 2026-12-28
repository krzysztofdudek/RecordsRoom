import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import type { Terminal } from '../../ports/terminal.ts';

export function terminalHere(): Terminal {
  const { stdin, stdout } = process;
  return {
    isThere: () => Boolean(stdin.isTTY && stdout.isTTY),
    shows: (lines) => { stdout.write(lines.map((line) => `${line}\n`).join('')); },
    asksHidden: (prompt) => new Promise((resolve) => {
      // With `terminal` the system repeats no key, and what readline would show goes nowhere.
      const nowhere = new Writable({ write: (_part, _how, done) => done() });
      const line = createInterface({ input: stdin, output: nowhere, terminal: true, historySize: 0 });
      let typed: string | undefined;
      line.on('line', (text) => {
        typed = text;
        line.close();
      });
      line.on('SIGINT', () => line.close());
      line.on('close', () => {
        stdout.write('\n');
        resolve(typed);
      });
      // Only now, for a key that came before would be shown.
      stdout.write(`${prompt} `);
    }),
  };
}
