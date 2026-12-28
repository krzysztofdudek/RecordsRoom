import { rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import type { Proposing } from '../../both/answers/offers.ts';
import { fieldsOf, fromJson } from '../../both/json.ts';
import type { Log } from '../../both/faults/offers.ts';

type Asked = { whoseIs(names: string[]): Promise<object>; older: { waits(isWhole: boolean): Promise<object>; proposes(lines: Proposing[]): Promise<object> } };

/** `records` asks here in which area its conversation stands, at a socket file that only this account can reach. One line with the names of the conversation, or with what it wants to know of the older archive here, and one with what the taker knows. */
export function askerDoor(path: string, { whoseIs, older }: Asked, log: Log) {
  const answerTo = async (said: unknown) => {
    const { older: word, isWhole, lines } = fieldsOf(said);
    if (word === 'waits') return older.waits(isWhole === true);
    // `records` has looked at the form of each line, and whoever else types here can only propose.
    if (word === 'proposes' && Array.isArray(lines)) return older.proposes(lines as Proposing[]);
    return whoseIs(Array.isArray(said) ? said.filter((one) => typeof one === 'string') : []);
  };
  // A taker that was killed leaves its file, and nobody could listen there.
  rmSync(path, { force: true });
  const door = createServer((line) => {
    line.on('error', () => { /* whoever asked has gone */ });
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => {
      answerTo(fromJson(text)).then((said) => line.end(`${JSON.stringify(said)}\n`), () => {
        // Any fault. Whoever asked hears that none answers.
        log.say('a call failed');
        line.destroy();
      });
    });
  });
  return door.listen({ path });
}
