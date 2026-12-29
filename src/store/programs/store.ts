import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { stderrLog } from '../../both/faults/adapters/log/stderr.ts';
import type { LogLine } from '../../both/faults/offers.ts';
import { pipes } from '../../both/line/adapters/helper-lines/pipes.ts';
import { isKeyGone, keyIn, storeIn } from '../../both/line/adapters/store-line/key.ts';
import { addressIn, certificateOf } from '../../both/line/offers.ts';
import { placesOf } from '../../both/places.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeStore } from '../app/store.ts';
import { modelIn } from '../search/adapters/meaning-model/server.ts';
import { callsDoor } from '../doors/calls.ts';
import { computersDoor } from '../doors/computers.ts';

const [, , home = '', port = '7373'] = process.argv;
const { own, archive, named, address } = placesOf(home);
/** How long until an address that is not there is looked for once more. */
const AGAIN = 10_000;
const endOver = (line: LogLine) => {
  stderrLog.say(line);
  process.exit(1);
};
// Node would print the words of what broke, and other accounts may read the log.
process.on('uncaughtException', () => endOver('a call failed'));
// Before anything else is made.
if (isKeyGone(archive, own, named)) endOver('the key of the store is gone');
const key = keyIn(archive, systemChance);
// The taker and `records` of this computer speak to the store as those of another one do.
storeIn(own, certificateOf(key));
// Only a release has it beside its programs.
const program = resolve(import.meta.dirname, '../../../llama/llama-server');
const chosen = join(dirname(address), 'model.txt');
const given = () => existsSync(chosen) ? readFileSync(chosen, 'utf8').trim() : undefined;
const store = await makeStore({ clock: systemClock, helpers: pipes(import.meta.dirname, home, stderrLog), log: stderrLog, ...existsSync(program) ? { model: modelIn({ folder: `${archive}/model`, program, clock: systemClock, given }) } : {} });
const listen = computersDoor(callsDoor({ store, clock: systemClock, log: stderrLog }), { key, cert: certificateOf(key) }, stderrLog);
listen({ host: '127.0.0.1', port: Number(port) });
const reached = existsSync(address) ? addressIn(readFileSync(address, 'utf8')) : undefined;
/** A private network may come up long after this computer. Only an address that this computer has is listened at, so never all of them at once. */
const listenThere = () => {
  if (reached && Object.values(networkInterfaces()).flat().some((one) => one?.address === reached.host)) listen(reached, () => systemClock.later(AGAIN, listenThere));
  else if (reached) systemClock.later(AGAIN, listenThere);
};
listenThere();
