// The lists of so many invented things of an older archive: the seconds, the memory, the room on the disk, and what a writer beside it notices.
//   node test/sizes/older-lists.ts [--things <n>] [--bytes <mean of a text>] [--in <folder on a disk>] [--free <GiB>]
// --free: so much stays free on the disk, 45 as for everybody without it.
// The archive is made in a folder of its own in ~/Temp, or where --in says, and goes at the end.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream, mkdirSync, mkdtempSync, readdirSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { signOf } from '../../src/both/areas/offers.ts';
import { archiveIn, CONFIG } from '../driver/home.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { apartOf, olderOf } from '../../src/store/records/domain/apart.ts';

const { values } = parseArgs({ options: { things: { type: 'string', default: '1000000' }, bytes: { type: 'string', default: '1500' }, in: { type: 'string', default: join(homedir(), 'Temp') }, free: { type: 'string', default: '45' } } });
const [THINGS, BYTES] = [Number(values.things), Number(values.bytes)];
const WORDS = 'the pilot store audit returns harbor mill kestrel finch Halden Studio on Monday can start after before we have not one shelf ledger count of and is was it'.split(' ');
let state = 7;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
/** Most texts are short, and a few are long. */
const said = () => Array.from({ length: Math.ceil(random() ** 3 * BYTES * 4 / 5) }, () => WORDS[Math.floor(random() * WORDS.length)]).join(' ');
const AREAS = ['Halden', 'Studio'];
const FIRST = Date.parse('2025-12-29T00:00:00Z');
const YEAR = 50 * 7 * 24 * 60 * 60_000;
const CAME = '2026-12-15T08:30:00.000Z';
const key = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 24);

/** Mostly lines of agents' programs, a few hundred in a file, and rows, conversations and messages beside them. */
function invented(n: number) {
  const at = new Date(FIRST + Math.floor(n / THINGS * YEAR)).toISOString();
  const [file, line] = [Math.floor(n / 400), n % 400];
  const base = { said: `${at.slice(0, 19)}Z`, computer: 'mill' };
  if (line === 1) return { ...base, kind: 'conversation', id: `mill/claude/${file}`, program: 'Claude Code', conversation: `s${file}`, title: `The count of ${file}`, folder: '/work/till' };
  const text = said();
  if (n % 20 === 7) return { ...base, kind: 'message', id: `teams/quay/${n}`, words: text, self: n % 2 === 1, ...n % 2 ? {} : { person: 'Bo Finch' }, who: n % 2 ? 'typed' : 'another person', original: JSON.stringify({ text }) };
  if (n % 20 === 13) return { ...base, kind: 'row', id: `row/mill/messages/["m${n}"]`, words: JSON.stringify({ id: `m${n}`, text: said() }) };
  const isAgent = n % 3 > 0;
  return { ...base, kind: 'line', id: `source/${file}/line/${line * 700}`, program: 'Claude Code', who: isAgent ? 'an agent' : 'typed', words: JSON.stringify({ uuid: key(`u${n}`), sessionId: `s${file}`, timestamp: at, type: isAgent ? 'assistant' : 'user', message: { role: isAgent ? 'assistant' : 'user', content: [{ type: 'text', text: said() }] } }) };
}

const home = mkdtempSync(join(values.in, 'older-lists-'));
const [ours, theirs] = ['ours', 'theirs'].map((name) => join(home, name)) as [string, string];
const archive = archiveIn(home);
const MB = (n: number) => `${(n / 1024 / 1024).toFixed(0)} MB`;
const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const sizeOf = (folder: string): number => readdirSync(folder, { withFileTypes: true }).reduce((so, one) => { const path = join(folder, one.name); return so + (one.isDirectory() ? sizeOf(path) : statSync(path, { throwIfNoEntry: false })?.size ?? 0); }, 0);
const PEAK = `data:text/javascript,process.on('exit',()=>process.stderr.write(JSON.stringify(process.resourceUsage())))`;

/** Runs a shipped program, with `beside` over and over until it ends. `says` is what it hears on its line. */
async function runs(name: string, typed: string[], beside: () => Promise<void>, says = '') {
  const began = performance.now();
  const program = spawn(process.execPath, ['--import', PEAK, `src/store/programs/${name}.ts`, ...typed], { env: { ...process.env, HOME: home }, stdio: ['pipe', 'pipe', 'pipe'] });
  program.stdin.end(says);
  let [out, err, isOver, room] = ['', '', false, 0];
  program.stdout.on('data', (part) => { out += part; });
  program.stderr.on('data', (part) => { err += part; });
  const closed = once(program, 'close').then(() => { isOver = true; });
  for (let n = 0; !isOver; n++) {
    await beside();
    if (n % 25 === 0) room = Math.max(room, readdirSync(home).includes('ours') ? sizeOf(ours) : 0);
    await Promise.race([setTimeout(20), closed]);
  }
  const { maxRSS, userCPUTime, systemCPUTime } = JSON.parse(err.slice(err.lastIndexOf('{"userCPUTime'))) as NodeJS.ResourceUsage;
  return { code: program.exitCode, lines: says ? (JSON.parse(out) as { answer: { lines: string[] } }).answer.lines : out.split('\n').slice(0, -1), told: `${s(performance.now() - began)}, ${s((userCPUTime + systemCPUTime) / 1000)} of the processor, ${MB(maxRSS * 1024)} of memory at most, ${MB(room)} on the disk at most` };
}

try {
  mkdirSync(join(home, CONFIG), { recursive: true });
  writeFileSync(join(home, CONFIG, 'older-floor.txt'), `${values.free}\n`);
  const records = recordsIn(archive);
  let began = performance.now();
  let bytes = 0;
  await records.hold();
  for (let n = 0; n < THINGS; n++) {
    const thing = invented(n);
    const text = JSON.stringify(thing);
    bytes += text.length;
    const older = olderOf(signOf(AREAS[Math.floor(n / 4000) % 5 ? 0 : 1]!));
    await records.add(n % 20_000 > 19_995 ? apartOf(older) : older, { source: 'older', place: 'cabinet', id: `${thing.kind}/${thing.id}`, version: '1', names: [key(`${n}`)], computer: 'kestrel', said: thing.said, came: CAME, sum: `${n}`, text });
    if (n % 20_000 === 0) {
      await records.settle();
      while (await records.press(512 * 1024 * 1024));
      await records.hold();
    }
  }
  await records.settle();
  while (await records.press(0));
  console.log(`${THINGS} things with ${MB(bytes)} of words, made in ${s(performance.now() - began)}; the archive has ${MB(sizeOf(archive))}, and ${MB(statfsSync(home).bavail * statfsSync(home).bsize)} are free`);

  let count = 0;
  const took: number[] = [];
  /** What a taker hands to the writer meanwhile. */
  const adds = async () => {
    const start = performance.now();
    await records.add(signOf('Halden'), { source: 'claude-code', place: 'returns', id: `beside ${count++}`, version: '1', computer: 'mill', came: CAME, sum: `beside ${count}`, text: 'x'.repeat(2000) });
    took.push(performance.now() - start);
  };
  const waited = () => { const all = took.splice(0).toSorted((a, b) => a - b); return `${all.length} pieces, half of them within ${all[all.length >> 1]!.toFixed(1)} ms, 99 of 100 within ${all[Math.floor(all.length * 0.99)]!.toFixed(1)} ms, the slowest ${all.at(-1)!.toFixed(1)} ms`; };
  for (began = performance.now(); performance.now() - began < 5_000;) { await adds(); await setTimeout(20); }
  console.log(`a writer alone: ${waited()}`);
  const wrote = await runs('lists', [home], adds, `${JSON.stringify({ n: 1, ask: { folder: ours, areas: AREAS, zone: 'UTC', withApart: true, upTo: await records.last(), whose: {} } })}\n`);
  console.log(`lists, ${wrote.code}: ${wrote.told}\na writer beside it: ${waited()}\n${wrote.lines.join('\n')}`);
  if (!statSync(join(ours, 'lists.tsv'), { throwIfNoEntry: false })) throw new Error('there is nothing to compare');

  // As the older archive would have them, but for a few.
  mkdirSync(theirs);
  const whole: string[] = [];
  for (const name of ['things', 'writers', 'forgotten', 'places']) {
    const out = createWriteStream(join(theirs, `${name}.tsv`));
    const its = createHash('sha256');
    let [n, lines] = [0, 0];
    const put = (line: string) => { lines += 1; its.update(line); return out.write(line); };
    if (name === 'things' || name === 'writers') for await (const line of createInterface({ input: createReadStream(join(ours, `${name}.tsv`)) })) {
      n += 1;
      const one = name === 'writers' ? line : n === 1000 ? '' : n === 2000 ? line.split('\t').with(6, '1').join('\t') : n === 3000 ? line.split('\t').with(3, 'Mill').join('\t') : line;
      if (one && !put(`${one}\n`)) await once(out, 'drain');
    }
    out.end();
    await once(out, 'close');
    whole.push(`${name}.tsv\t${lines}\tsha256:${its.digest('hex')}\n`);
  }
  writeFileSync(join(theirs, 'lists.tsv'), whole.toSorted().join(''));
  const compared = await runs('compare-lists', [ours, theirs], adds);
  console.log(`compare, ${compared.code}: ${compared.told}\na writer beside it: ${waited()}\n${compared.lines.join('\n')}`);
  records.close();
} finally {
  rmSync(home, { recursive: true, force: true });
}
