import { rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import type { Proposing } from '../../both/answers/offers.ts';
import { askedFrom, type CollectionsAsked, type Settles } from '../../both/line/offers.ts';
import type { Log } from '../../both/faults/offers.ts';

type Taker = { whoseIs(names: string[]): Promise<object>; whatWaits(): Promise<object>; settle(settles: Settles): Promise<string>; collections(asked: CollectionsAsked): Promise<object>; older: { waits(isWhole: boolean): Promise<object>; proposes(lines: Proposing[]): Promise<object> } };

/** `records` asks here in which area its conversation stands, and what waits, here or in an older archive, at a socket file that only this account can reach. One line with the question, and one with what the taker knows. */
export function askerDoor(path: string, taker: Taker, log: Log) {
  const answer = async (text: string): Promise<object> => {
    const asked = askedFrom(text);
    if ('names' in asked) return taker.whoseIs(asked.names);
    if ('waits' in asked) return taker.whatWaits();
    if ('collections' in asked) return taker.collections(asked.collections);
    if ('settles' in asked) return { settled: await taker.settle(asked.settles) };
    // `records` has looked at the form of each line, and whoever else types here can only propose.
    return 'lines' in asked ? taker.older.proposes(asked.lines as Proposing[]) : taker.older.waits(asked.isWhole);
  };
  // A taker that was killed leaves its file, and nobody could listen there.
  rmSync(path, { force: true });
  const door = createServer((line) => {
    line.on('error', () => { /* whoever asked has gone */ });
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => {
      answer(text).then((said) => line.end(`${JSON.stringify(said)}\n`), () => {
        // Any fault. Whoever asked hears that none answers.
        log.say('a call failed');
        line.destroy();
      });
    });
  });
  return door.listen({ path });
}
