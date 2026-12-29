// The index over a million invented things in 60 weeks, six in ten of them with words: the seconds, the longest step and
// the memory for making it, its size, the time that questions take, and that for taking a hundred texts out. The first of
// each question is the one after a quiet time.
//   node test/sizes/searching.ts [things]
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { aboutOf, make, sealOf } from '../../src/store/records/adapters/records/file.ts';
import { attachmentsIn } from '../../src/store/records/adapters/files/folder.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { textSum } from '../../src/store/records/domain/piece.ts';
import type { Register } from '../../src/store/records/offers.ts';
import { filesIn } from '../../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../../src/store/search/adapters/index/words.ts';
import { vectorsIn } from '../../src/store/search/adapters/vectors/files.ts';
import { wordsInto } from '../../src/store/search/adapters/index-writing/words.ts';
import { find, follower, forget } from '../../src/store/search/offers.ts';

const WEEKS = 60;
const MOST_MB = { making: 500, asking: 250, forgetting: 500 };
const AREA = 'a1a1a1a1a1a1';
const DAY = 24 * 60 * 60_000;
let state = 7;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;

/** 80,000 words, of which the first stand everywhere and most nearly nowhere, as in any language. */
const VOCABULARY = 80_000;
const SYLLABLES = 'ba co da fe gi ha lo mi nu pe ra si ta ve wo za bre cha dro fli gra kle pla sto tri'.split(' ');
const wordAt = (n: number) => {
  let word = '';
  for (let left = n + 30; left > 0; left = Math.floor(left / SYLLABLES.length)) word += SYLLABLES[left % SYLLABLES.length];
  return word;
};
const words = Array.from({ length: VOCABULARY }, (_, n) => wordAt(n));
const said = (count: number) => Array.from({ length: count }, () => words[Math.floor(VOCABULARY ** random()) - 1]).join(' ');

function lineOf(n: number, at: string) {
  const kind = random();
  const [uuid, base] = [`line-${n}`, { sessionId: `returns ${n % 5000}`, timestamp: at }];
  if (kind < 0.3) return JSON.stringify({ type: 'user', uuid, ...base, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `call-${n}`, content: said(120) }] } });
  if (kind < 0.4) return JSON.stringify({ type: 'mode', mode: 'plan', sessionId: base.sessionId });
  return JSON.stringify({ type: 'assistant', uuid, ...base, message: { role: 'assistant', content: [{ type: 'text', text: said(5 + Math.floor(random() ** 3 * 250)) }] } });
}

/** Written straight into the files, for taking each in alone would last many times as long. */
function fill(folder: string, things: number) {
  recordsIn(folder).close();
  const where = join(folder, 'areas', AREA, 'records');
  mkdirSync(where, { recursive: true });
  for (let week = 0; week < WEEKS; week++) {
    const monday = Date.parse('2026-12-14') - week * 7 * DAY;
    make(join(where, `${new Date(monday).toISOString().slice(0, 10)}.1.sqlite`), (file) => {
      const put = file.prepare('insert into pieces values (?, ?, ?, ?, ?, ?, null, null)');
      file.exec('begin');
      for (let number = WEEKS - week; number <= things; number += WEEKS) {
        const at = new Date(monday + Math.floor(number / things * 7 * DAY)).toISOString();
        const text = lineOf(number, at);
        const line = Buffer.from(text);
        const about = aboutOf({ source: 'claude-code', place: `returns ${number % 5000}`, id: `line-${number}`, version: '1', computer: number % 3 ? 'kestrel' : 'mill', said: at, came: at, sum: textSum(text), text });
        put.run(number, sealOf(number, about, line), about, at, line.length, line);
      }
      file.exec('commit');
    });
  }
  // The files came past the writer, so its state has to hear how far their numbers go.
  const numbers = new DatabaseSync(join(folder, 'state.sqlite'));
  numbers.exec(`insert into numbers values (${things})`);
  numbers.close();
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const peak = () => process.resourceUsage().maxRSS / 1024;
const over = (what: keyof typeof MOST_MB) => {
  const mb = peak();
  console.log(`${what}: peak memory ${mb.toFixed(0)} MB, and it may take ${MOST_MB[what]} MB`);
  if (mb > MOST_MB[what]) process.exitCode = 1;
};

async function making(folder: string) {
  const records = recordsIn(folder);
  const files = await records.files(AREA);
  const register: Register = { files: async () => files, numberOf: async () => undefined, keyOf: async () => undefined, lastOf: async () => undefined, isMade: async () => true, add: async () => {}, hold: async () => {}, settle: async () => {}, clear: async () => {}, withCalls: async () => [], highestIn: async () => 0, remove: async () => {} };
  const step = follower({ records, files: attachmentsIn(folder), register, index: wordsInto((area) => filesIn(`${folder}/areas/${area}`), { bytes: randomBytes }), room: { free: async () => Infinity }, floor: 0, mayTryAnew: () => true });
  const began = performance.now();
  let [steps, longest] = [0, 0];
  for (let more: unknown = 'more'; more === 'more'; steps++) {
    const from = performance.now();
    more = await step();
    longest = Math.max(longest, performance.now() - from);
  }
  const size = (at: string) => readdirSync(at, { withFileTypes: true }).filter((one) => one.isFile()).reduce((so, one) => so + statSync(join(at, one.name)).size, 0) / 1024 / 1024;
  const area = join(folder, 'areas', AREA);
  console.log(`made in ${seconds(performance.now() - began)}, ${steps} steps, the longest ${seconds(longest)}; the index has ${size(area).toFixed(0)} MB, the records ${size(join(area, 'records')).toFixed(0)} MB`);
  over('making');
}

const QUESTIONS: [string, object][] = [
  ['a rare word', { words: [words[60_000]] }],
  ['a word in one of a hundred texts', { words: [words[900]] }],
  ['the most common word', { words: [words[1]] }],
  ['two common words', { words: [words[2], words[3]] }],
  ['a common word and a rare one', { words: [words[1], words[50_000]] }],
  ['four words of one wording', { words: [`${words[5]} ${words[40]} ${words[300]} ${words[2]}`] }],
  ['three letters', { words: ['bab'] }],
  ['words that no text has together', { words: [words[70_001], words[70_002], words[1]] }],
  ['a common word on one computer in one day', { words: [words[1]], computer: 'mill', day: '2026-11-04' }],
  ['a common word as of a moment', { words: [words[1]], 'as-of': '2026-06-04T12:00:00Z' }],
  ['a filter that leaves nothing', { words: [words[900]], source: 'mail' }],
];
async function asking(folder: string) {
  const index = wordsIn(filesIn(join(folder, 'areas', AREA)));
  for (const [what, question] of QUESTIONS) {
    const times: number[] = [];
    let found = 0;
    for (let time = 0; time < 5; time++) {
      const from = performance.now();
      const said = await find(index, vectorsIn(join(folder, 'areas', AREA)), question, { zone: 'UTC', day: '2026-12-15' });
      times.push(performance.now() - from);
      found = typeof said !== 'string' && 'results' in said ? said.results.length : NaN;
    }
    const [first = 0, ...others] = times;
    console.log(`${what}: ${first.toFixed(0)} ms, then ${others.toSorted((a, b) => a - b)[2]!.toFixed(0)} ms, ${found} results`);
  }
  over('asking');
}

async function forgetting(folder: string) {
  const index = wordsInto((area) => filesIn(`${folder}/areas/${area}`), { bytes: randomBytes });
  const began = performance.now();
  const signs = await forget(index, AREA, Array.from({ length: 100 }, (_, n) => 1 + n * 97));
  console.log(`100 things taken out in ${seconds(performance.now() - began)}, ${signs.length} of them with words`);
  over('forgetting');
}

const [, , given = '1000000', folder] = process.argv;
const STAGES = { making, asking, forgetting };
if (folder) await STAGES[given as keyof typeof STAGES](folder);
else {
  const made = mkdtempSync(join(tmpdir(), 'searching-'));
  try {
    fill(made, Number(given));
    console.log(`${given} things in ${WEEKS} weeks, ${createHash('sha256').update(words.join()).digest('hex').slice(0, 8)}`);
    for (const what of Object.keys(STAGES)) if (spawnSync(process.execPath, ['--no-warnings', import.meta.filename, what, made], { stdio: 'inherit' }).status !== 0) process.exitCode = 1;
  } finally {
    rmSync(made, { recursive: true, force: true });
  }
}
