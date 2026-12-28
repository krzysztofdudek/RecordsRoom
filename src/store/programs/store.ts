import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { stderrLog } from '../../both/faults/adapters/log/stderr.ts';
import type { LogLine } from '../../both/faults/offers.ts';
import { pipes } from '../../both/line/adapters/helper-lines/pipes.ts';
import { keyIn, storeIn } from '../../both/line/adapters/store-line/key.ts';
import { certificateOf } from '../../both/line/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeStore } from '../app/store.ts';
import { callsDoor } from '../doors/calls.ts';
import { computersDoor } from '../doors/computers.ts';

const [, , folder = '', port = '7373'] = process.argv;
const endOver = (line: LogLine) => {
  stderrLog.say(line);
  process.exit(1);
};
// Node would print the words of what broke, and other accounts may read the log.
process.on('uncaughtException', () => endOver('a call failed'));
const stands = (name: string) => existsSync(`${folder}/${name}`);
// Made anew, they would lock out every computer that knows this store. The key is made before anything else, and the orders before the first thing comes in.
if ((stands('writer.sqlite') || stands('areas')) && !stands('key.pem')) endOver('the key of the store is gone');
if (stands('areas') && !stands('orders.sqlite')) endOver('the orders are gone');
const key = keyIn(folder, systemChance);
// The taker and `records` of this computer speak to the store as those of another one do.
storeIn(`${homedir()}/.local/share/records-room`, certificateOf(key));
const store = await makeStore({ clock: systemClock, helpers: pipes(import.meta.dirname, folder, stderrLog) });
computersDoor(callsDoor({ store, clock: systemClock, log: stderrLog }), { key, cert: certificateOf(key) }, Number(port), stderrLog);
