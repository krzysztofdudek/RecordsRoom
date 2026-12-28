import { rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { fromJson } from '../../both/json.ts';
import type { Log } from '../../both/faults/offers.ts';

/** `records` asks here in which area its conversation stands, at a socket file that only this account can reach. One line with the names of the conversation, and one with what the taker knows. */
export function askerDoor(path: string, whoseIs: (names: string[]) => Promise<object>, log: Log) {
  // A taker that was killed leaves its file, and nobody could listen there.
  rmSync(path, { force: true });
  const door = createServer((line) => {
    line.on('error', () => { /* whoever asked has gone */ });
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => {
      const names = fromJson(text);
      whoseIs(Array.isArray(names) ? names.filter((one) => typeof one === 'string') : []).then((said) => line.end(`${JSON.stringify(said)}\n`), () => {
        // Any fault. Whoever asked hears that none answers.
        log.say('a call failed');
        line.destroy();
      });
    });
  });
  return door.listen({ path });
}
