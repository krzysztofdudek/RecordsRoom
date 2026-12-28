import { existsSync, readFileSync } from 'node:fs';
import { nobody } from '../../both/answers/offers.ts';
import { stderrLog } from '../../both/faults/adapters/log/stderr.ts';
import { keyIn } from '../../both/line/adapters/store-line/key.ts';
import { tlsLine } from '../../both/line/adapters/store-line/tls.ts';
import { certificateOf } from '../../both/line/offers.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { systemZone } from '../../both/time/adapters/clock/zone.ts';
import { makeOpen } from '../app/open.ts';
import { makeRecords } from '../app/records.ts';
import { callerHere } from '../asking/adapters/caller/programs-above.ts';
import { takerAt } from '../asking/adapters/own-taker/socket.ts';
import { terminalHere } from '../asking/adapters/terminal/tty.ts';
import { terminalDoor } from '../doors/terminal.ts';

const [, , home = '', host = '127.0.0.1', port = '7373', on = host, ...typed] = process.argv;
const print = (text: string, code: number) => { process.stdout.write(text ? `${text}\n` : '', () => process.exit(code)); };
const end = () => {
  stderrLog.say('a call failed');
  print(nobody({ reason: 'failed', here: true }, 'UTC').lines.join('\n'), 1);
};
// Node would print the words of what broke, and an agent reads them.
process.on('uncaughtException', end);
const folder = `${home}/.local/share/records-room`;
const key = keyIn(folder, systemChance);
const known = `${folder}/store.pem`;
const ports = {
  caller: callerHere(),
  store: tlsLine({ host, port: Number(port), key, store: existsSync(known) ? readFileSync(known, 'utf8') : certificateOf(key), clock: systemClock }),
  on,
  zone: systemZone(),
};
const records = makeRecords({ ...ports, clock: systemClock, taker: takerAt(`${folder}/taker.sock`, systemClock) });
const open = makeOpen({ ...ports, terminal: terminalHere() });
const { code, text } = await terminalDoor({ records, open }, typed);
print(text, code);
