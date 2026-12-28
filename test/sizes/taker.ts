// A conversation of 500 MB through the shipped taker to the shipped store: what the taker holds at its peak while it copies all
// of it and brings for a minute, and how fast it does both. It may take 160 MB, and more only while it brings one of the longest lines.
//   node test/sizes/taker.ts [<MB of the conversation>]
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cardsIn } from '../../src/both/areas/adapters/card-files/folder.ts';
import { keyIn } from '../../src/both/line/adapters/store-line/key.ts';
import { certificateOf, publicHalf } from '../../src/both/line/domain/certificate.ts';
import { ordersIn } from '../../src/store/person/adapters/orders/file.ts';
import { sumOfCards } from '../../src/taker/app/taker.ts';
import { startedStore } from '../driver/store.ts';
import { openT3 } from '../driver/t3.ts';
import { startedTaker } from '../driver/taker.ts';

const MB = 1024 * 1024;
const size = Number(process.argv[2] ?? 500) * MB;
/** The longest lines of each conversation, in signs, and the megabytes that the taker may hold. */
const KINDS = [
  { what: 'lines of 20 KB, and pictures of 700 KB', long: [], picture: 700_000, most: 160 },
  { what: 'the same with pictures of 2 MB and a line that only just fits a message, with a sign that makes all of it wide', long: [10 * MB - 1000, 3_900_000], picture: 2 * MB, most: 260 },
];
const peakOf = (pid: number) => Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))![1]) / 1024;
const scratch = mkdtempSync(join(tmpdir(), 'taker-size-'));

const measured = await Promise.all(KINDS.map(async ({ what, long, picture, most }, at) => {
  const [home, archive] = [join(scratch, `home ${at}`), join(scratch, `archive ${at}`)];
  for (const folder of [join(home, '.config/areas'), join(archive, 'cards')]) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'This computer.txt'), 'kestrel\n');
    writeFileSync(join(folder, 'Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'] }));
  }
  const own = join(home, '.local/share/records-room');
  const orders = ordersIn(archive);
  await orders.give('kestrel', publicHalf(keyIn(own, { bytes: randomBytes })));
  orders.close();

  // As if the taker had run here for a minute already. It brings nothing new before the cards have stood for one.
  const cards = sumOfCards(await cardsIn(join(home, '.config/areas'), 'kestrel', home).read());
  writeFileSync(join(own, 'note.json'), JSON.stringify({ heard: 'away', since: '2026-12-15T08:30:00.000Z', cards }));

  // About half of the lines have no id, as in the files of December 2026.
  mkdirSync(join(home, '.claude/projects/returns'), { recursive: true });
  const path = join(home, '.claude/projects/returns/one.jsonl');
  const line = (length: number) => `${JSON.stringify({ type: 'user', uuid: randomBytes(8).toString('hex'), timestamp: '2026-12-15T08:30:00.000Z', cwd: '/work/returns', message: { role: 'user', content: `${randomBytes(length / 2).toString('hex')}${length > MB ? '\u017c' : ''}` } })}\n`;
  const mode = `${JSON.stringify({ type: 'mode', mode: 'plan', sessionId: 'one' })}\n`;
  writeFileSync(path, [1000, ...long].map(line).join(''));
  while (statSync(path).size < size) appendFileSync(path, Array.from({ length: 50 }, (_, n) => `${line(n ? 20_000 : picture)}${mode}`).join(''));
  const all = statSync(path).size;

  // Without T3 nobody can say yet whether it has the conversation, and the file would wait.
  openT3(join(home, '.t3/userdata/statev2.sqlite')).close();

  const store = await startedStore(archive);
  writeFileSync(join(own, 'store.pem'), certificateOf(readFileSync(join(archive, 'key.pem'), 'utf8')));
  const began = performance.now();
  const taker = startedTaker(home, store.port);
  try {
    const { heard, waits } = await taker.noted(180_000);
    const peak = peakOf(taker.pid);
    console.log(`${(all / MB).toFixed(0)} MB, ${what}: the taker held ${peak.toFixed(0)} MB at its peak, and ${((all - Number(waits)) / MB).toFixed(0)} MB were in the store after ${((performance.now() - began) / 1000).toFixed(1)} s. ${heard}`);
    return peak < most && heard === 'heard';
  } finally {
    await taker.kill();
    await store.kill();
  }
}));
rmSync(scratch, { recursive: true, force: true });
process.exitCode = measured.every(Boolean) ? 0 : 1;
