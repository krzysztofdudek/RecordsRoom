// An invented T3 with 8,000 threads, one of them of 40,000 rows, through the shipped taker: the longest step for which it has
// T3's database open, what it holds at its peak while it copies all of it, what a minute costs in which nothing happens, and
// the same when the turn of those 40,000 rows is taken back, so that all of them come again.
// No step may take a second, and the taker may hold 160 MB.
//   node test/sizes/t3.ts [<MB of the long thread>]
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { t3At } from '../../src/taker/sources/adapters/source-t3/sqlite.ts';
import type { Stamp } from '../../src/taker/sources/offers.ts';
import { openT3 } from '../driver/t3.ts';
import { startedTaker } from '../driver/taker.ts';

const MB = 1024 * 1024;
const ROWS = 40_000;
const THREADS = 8000;
const size = Number(process.argv[2] ?? 200) * MB;
const QUIET = 20;
const home = mkdtempSync(join(tmpdir(), 't3-size-'));
const own = join(home, '.local/share/records-room');
const fileOf = (pid: number, name: string) => readFileSync(`/proc/${pid}/${name}`, 'utf8');
const peakOf = (pid: number) => Number(/VmHWM:\s+(\d+)/.exec(fileOf(pid, 'status'))![1]) / 1024;
/** The system counts in hundredths of a second. */
const spentBy = (pid: number) => fileOf(pid, 'stat').split(') ')[1]!.split(' ').slice(11, 13).reduce((so, one) => so + Number(one) / 100, 0);

mkdirSync(join(home, '.config/areas'), { recursive: true });
writeFileSync(join(home, '.config/areas/This computer.txt'), 'kestrel\n');
writeFileSync(join(home, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'] }));
mkdirSync(join(home, '.claude/projects'), { recursive: true });
const path = join(home, '.t3/userdata/statev2.sqlite');
const t3 = openT3(path);
const at = (n: number) => new Date(Date.parse('2026-12-01T08:30:00.000Z') + n * 1000).toISOString();
const words = (length: number) => randomBytes(length / 2).toString('hex');
t3.project('returns', 'Returns', '/work/returns');
const thread = (id: string, n: number) => t3.put('threads', { thread_id: id, project_id: 'returns', title: 'The pilot', created_at: at(n), updated_at: at(n), payload_json: JSON.stringify({ id }) });
const message = (id: string, of: string, n: number, length: number) => t3.put('messages', { message_id: id, thread_id: of, run_id: 'run-1', role: 'user', streaming: 0, created_at: at(n), updated_at: at(n), payload_json: JSON.stringify({ id, role: 'user', text: words(length), createdBy: 'user', creationSource: 'web' }) });
t3.file.exec('begin');
for (let n = 0; n < THREADS; n++) {
  thread(`t${n}`, n);
  message(`m${n}`, `t${n}`, n, 200);
}
thread('long', THREADS);
for (let n = 0; n < ROWS; n++) {
  if (n % 10) t3.put('turn_items', { turn_item_id: `e${n}`, thread_id: 'long', run_id: 'run-1', ordinal: n, type: 'command_execution', status: 'completed', updated_at: at(n), payload_json: JSON.stringify({ id: `e${n}`, type: 'command_execution', input: 'ls', output: words(n % 400 === 1 ? 300_000 : (size - ROWS / 400 * 300_000) / ROWS) }) });
  else message(`l${n}`, 'long', n, 2000);
}
const turn = (status: string) => t3.put('runs', { run_id: 'run-1', thread_id: 'long', ordinal: 1, status, requested_at: at(0), completed_at: at(ROWS), payload_json: JSON.stringify({ status }) });
turn('completed');
t3.file.exec('commit');

let longest = 0;
const timed = async <T>(step: () => Promise<T>) => {
  const began = performance.now();
  const got = await step();
  longest = Math.max(longest, performance.now() - began);
  return got as Exclude<T, string>;
};
const source = t3At(path, '');
await timed(() => source.threads());
await timed(() => source.conversations());
const through = async () => {
  const stamps: Stamp[] = [];
  for (let next: string | undefined, first = true; first || next; first = false) {
    const page = await timed(() => source.stamps('long', next));
    stamps.push(...page.rows);
    ({ next } = page);
  }
  for (let from = 0; from < stamps.length; from += 100) await timed(() => source.rows('long', 'returns', stamps.slice(from, from + 100).map(({ id }) => id)));
  return stamps;
};
const stamps = await through();

const stampThen = new Map(stamps.map(({ id, stamp }) => [id, stamp]));
const heldNow = () => readdirSync(own).reduce((so, name) => so + statSync(join(own, name)).size, 0) / MB;

const began = performance.now();
let taker = startedTaker(home, 1);
try {
  await taker.noted(180_000, (note) => note.t3 !== undefined);
  const [seconds, spent] = [(performance.now() - began) / 1000, spentBy(taker.pid)];
  const peak = peakOf(taker.pid);
  await taker.kill();
  // Here its minute is a second.
  taker = startedTaker(home, 1, 1000);
  let last = '';
  const look = async () => { last = String((await taker.noted(60_000, (note) => note.at !== last)).at); };
  for (let n = 0; n < 3; n++) await look();
  const before = spentBy(taker.pid);
  for (let n = 0; n < QUIET; n++) await look();
  const quiet = (spentBy(taker.pid) - before) / QUIET;
  const heldThen = heldNow();
  const [backFrom, spentThen] = [performance.now(), spentBy(taker.pid)];
  t3.file.exec('begin');
  turn('rolled_back');
  thread('long', THREADS + 1);
  t3.file.exec('commit');
  const first = longest;
  longest = 0;
  const again = (await through()).filter(({ id, stamp }) => stamp !== stampThen.get(id)).length;
  // It is through when three looks in a row cost what a quiet one does.
  for (let calm = 0; calm < 3;) {
    const from = spentBy(taker.pid);
    await look();
    calm = spentBy(taker.pid) - from < 3 * quiet + 0.05 ? calm + 1 : 0;
  }
  const back = { seconds: (performance.now() - backFrom) / 1000, spent: spentBy(taker.pid) - spentThen, peak: peakOf(taker.pid), held: heldNow() };
  console.log(`${stamps.length} rows of one thread, ${(statSync(path).size / MB).toFixed(0)} MB in T3: the longest step took ${first.toFixed(0)} ms. The taker copied all of it in ${seconds.toFixed(1)} s, ${spent.toFixed(1)} s of the processor, into ${heldThen.toFixed(0)} MB, and held ${peak.toFixed(0)} MB at its peak. A quiet minute costs ${(quiet * 1000).toFixed(0)} ms of the processor. When their turn was taken back ${again} rows came again: the longest step took ${longest.toFixed(0)} ms, and the taker was through in ${back.seconds.toFixed(1)} s, ${back.spent.toFixed(1)} s of the processor, held ${back.peak.toFixed(0)} MB at its peak and has ${back.held.toFixed(0)} MB on the disk`);
  process.exitCode = Math.max(first, longest) < 1000 && Math.max(peak, back.peak) < 160 && again > ROWS ? 0 : 1;
} finally {
  await taker.kill();
  t3.close();
  rmSync(home, { recursive: true, force: true });
}
