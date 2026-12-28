// One packed file with 256 MB of invented lines: its size, the seconds and the memory.
//   node test/sizes/packed.ts
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { textSum } from '../../src/store/records/domain/piece.ts';
import { FULL } from '../../src/store/records/domain/week.ts';

const WORDS = 'the pilot store audit returns harbor mill kestrel finch Halden Studio on Monday can start after before we have not one shelf ledger count of and is was it'.split(' ');
let state = 7;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const said = (words: number) => Array.from({ length: words }, () => WORDS[Math.floor(random() * WORDS.length)]).join(' ');
/** Pictures that stand in a line, some of them many times in one conversation, as a screenshot does. */
let last = '';
const picture = () => {
  if (random() < 0.5 && last) return last;
  return last = randomBytes(60_000 + Math.floor(random() * 90_000)).toString('base64');
};
const line = (n: number) => JSON.stringify({ type: n % 3 ? 'assistant' : 'user', id: createHash('sha256').update(`${n}`).digest('hex'), content: n % 40 === 39 ? picture() : said(Math.floor(random() ** 3 * 900) + 5) });

const AREA = 'a1a1a1a1a1a1';
const folder = mkdtempSync(join(tmpdir(), 'packed-'));
try {
  const records = recordsIn(folder);
  const came = '2026-12-15T08:30:00.000Z';
  let bytes = 0;
  let count = 0;
  const hash = createHash('sha256');
  const began = performance.now();
  for (; bytes < FULL; count++) {
    const text = line(count);
    bytes += Buffer.byteLength(text);
    hash.update(text);
    await records.add(AREA, { source: 'claude-code', place: 'returns', id: `${count}`, version: '1', computer: 'kestrel', came, sum: textSum(text), text });
  }
  const written = performance.now();
  const where = join(folder, 'areas', AREA, 'records');
  const size = () => readdirSync(where).reduce((so, name) => so + statSync(join(where, name)).size, 0);
  const loose = size();
  const start = performance.now();
  if (!await records.tidy('2026-12-15T09:00:00.000Z')) throw new Error('nothing was packed');
  const packed = performance.now();
  const peak = process.resourceUsage().maxRSS / 1024;
  const read = createHash('sha256');
  let from = 0;
  const file = Object.keys(await records.files(AREA))[0]!;
  const some = async () => {
    const found = await records.after(AREA, file, from, 2000);
    return typeof found === 'string' ? [] : found.pieces;
  };
  for (let pieces = await some(); pieces.length; pieces = await some()) {
    for (const piece of pieces) read.update(piece.text);
    from = pieces.at(-1)!.number;
  }
  records.close();
  const MB = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
  const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  console.log(`${count} lines, ${MB(bytes)} of them, written in ${s(written - began)}; the open file was ${MB(loose)}`);
  console.log(`packed: ${MB(size())}, ${(size() / bytes * 100).toFixed(0)}% of the lines, in ${s(packed - start)}; peak memory until then ${peak.toFixed(0)} MB`);
  const same = read.digest('hex') === hash.digest('hex');
  console.log(same ? 'every line reads back the same' : 'NOT THE SAME');
  process.exitCode = same ? 0 : 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
