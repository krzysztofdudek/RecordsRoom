// A conversation of 500 MB, and a file of 500 MB that a message of T3 names, through the shipped taker to the shipped store: what the taker holds at its peak while it copies all
// of it and brings for a minute, and how fast it does both. It may take 160 MB, and more only while it brings one of the longest lines.
//   node test/sizes/taker.ts [<MB of the conversation>]
import { execFileSync } from 'node:child_process';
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
import { hasChosen } from '../driver/person.ts';

const MB = 1024 * 1024;
const size = Number(process.argv[2] ?? 500) * MB;
/** The longest lines of each conversation, in signs, and the megabytes that the taker may hold. `file`: the conversation is short, and all of the size is in what somebody attached. */
const KINDS = [
  { what: 'lines of 20 KB, and pictures of 700 KB', long: [], picture: 700_000, most: 160 },
  { what: 'the same with pictures of 2 MB and a line that only just fits a message, with a sign that makes all of it wide', long: [10 * MB - 1000, 3_900_000], picture: 2 * MB, most: 260 },
  { what: 'attached to a message of T3', long: [], picture: 1000, most: 160, file: true },
];
const isMac = process.platform === 'darwin';
/** What the system counts as this program's own. The most that stood in memory for it says more on macOS: also what it has given back, and the pages of Node's file. */
const peakOf = (pid: number) => isMac ? Number(/phys_footprint_peak: (\d+) MB/.exec(execFileSync('footprint', [`${pid}`], { encoding: 'utf8' }))![1]) : Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))![1]) / 1024;
const scratch = mkdtempSync(join(tmpdir(), 'taker-size-'));

const measured = await Promise.all(KINDS.map(async ({ what, long, picture, most, file = false }, at) => {
  const [home, archive] = [join(scratch, `home ${at}`), join(scratch, `archive ${at}`)];
  for (const folder of [join(home, '.config/areas'), join(archive, '.config/areas')]) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'This computer.txt'), 'kestrel\n');
    writeFileSync(join(folder, 'Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'] }));
  }
  const own = join(home, '.local/share/records-room');
  hasChosen(archive);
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
  while (!file && statSync(path).size < size) appendFileSync(path, Array.from({ length: 50 }, (_, n) => `${line(n ? 20_000 : picture)}${mode}`).join(''));

  // Without T3 nobody can say yet whether it has the conversation, and the file would wait.
  const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
  const attached = join(home, '.t3/userdata/attachments/thread-a7000000-0000-4000-8000-0000000000a1.mov');
  if (file) {
    mkdirSync(join(home, '.t3/userdata/attachments'));
    for (let left = size; left > 0; left -= 50 * MB) appendFileSync(attached, randomBytes(Math.min(left, 50 * MB)));
    // Nobody can set back when a real file came, so its message is from long after that.
    const day = '2999-01-01T00:00:00.000Z';
    t3.project('returns', 'Returns', '/work/returns');
    t3.put('threads', { thread_id: 'thread', project_id: 'returns', title: 'The film', created_at: day, updated_at: day, payload_json: '{}' });
    t3.put('messages', { message_id: 'gives', thread_id: 'thread', run_id: null, role: 'user', streaming: 0, created_at: day, updated_at: day, payload_json: JSON.stringify({ id: 'gives', role: 'user', text: 'The film.', createdBy: 'user', creationSource: 'web', attachments: [{ type: 'file', id: 'thread-a7000000-0000-4000-8000-0000000000a1', name: 'training.mov', mimeType: 'video/quicktime', sizeBytes: size }] }) });
  }
  t3.close();
  const all = file ? size : statSync(path).size;

  const store = await startedStore(archive);
  writeFileSync(join(own, 'store.pem'), certificateOf(readFileSync(join(archive, 'key.pem'), 'utf8')));
  const began = performance.now();
  const taker = startedTaker(home, store.port);
  try {
    const { heard, waits } = await taker.noted(180_000, (note) => !file || note.waits === 0);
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
