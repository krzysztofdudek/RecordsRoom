// Whether the search by meaning finds what it should, with the shipped store, its `llama-server` and the real model: invented texts, and questions that hold none of their words.
//   node test/meaning/finds.ts <folder of a release> <file of the model>
// It fetches nothing. The archive lies beside the model for so long, for on another disk it would have to be copied.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { MEANT } from '../../sim/worlds/polish.ts';
import { tlsLine } from '../../src/both/line/adapters/store-line/tls.ts';
import { keyFrom, publicHalf } from '../../src/both/line/domain/certificate.ts';
import { ordersIn } from '../../src/store/person/adapters/orders/file.ts';
import { hasChosen } from '../driver/person.ts';
import { startedStore } from '../driver/store.ts';

type Found = { looked?: string; gaps: { reason: string }[]; notes: { note: string }[]; results: { id: { outside: string }; by?: string }[] };
/** Of so many questions each may miss one, for a model is not a list of words. */
const RIGHT = 0.9;
const [, , release = '', model = ''] = process.argv;
const folder = mkdtempSync(join(dirname(resolve(model)), 'finds-'));
mkdirSync(join(folder, '.config/areas'), { recursive: true });
writeFileSync(join(folder, '.config/areas/This computer.txt'), 'kestrel\n');
writeFileSync(join(folder, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['this computer'] }));
writeFileSync(join(folder, 'model.txt'), resolve(model));
hasChosen(folder);
const key = keyFrom(randomBytes(32));
const orders = ordersIn(folder);
await orders.give('kestrel', publicHalf(key));
orders.close();
const store = await startedStore(folder, '', resolve(release));
const line = tlsLine({ host: '127.0.0.1', port: store.port, key, store: readFileSync(join(folder, '.local/share/records-room/store.pem'), 'utf8'), clock: { now: () => new Date().toISOString(), later: () => () => {} } });
const ask = async (question: string, more: object = {}) => {
  const from = performance.now();
  const said = await line.ask({ area: 'Halden', conversations: [], zone: 'UTC', day: store.now().slice(0, 10), question: { words: ['quillbarrow'], question, limit: 5, ...more } });
  assert.equal(said.said, 'answered', JSON.stringify(said));
  return { ...(said as unknown as { answer: Found }).answer, ms: performance.now() - from };
};
try {
  const said = store.now();
  const beat = () => line.beat(store.now(), undefined, [{ area: 'Halden', upTo: store.now(), waits: 0 }]);
  assert.equal((await beat()).said, 'heard');
  const brought = await line.bring(MEANT.map(({ id, text }) => ({ area: 'Halden', source: 'claude-code', place: id, id, version: '1', said, text: JSON.stringify({ type: 'user', uuid: id, sessionId: id, timestamp: said, message: { role: 'user', content: text } }) })));
  assert.equal(brought.said, 'taken', JSON.stringify(brought));
  const began = performance.now();
  for (let all = 0; all < MEANT.length; await sleep(500)) {
    if (performance.now() - began > 120_000) throw new Error(`only ${all} are counted: ${store.log.join('\n')}`);
    all = new Set((await ask('anything', { limit: 50 })).results?.map(({ id }) => id.outside)).size;
  }
  console.log(`${MEANT.length} texts counted after ${((performance.now() - began) / 1000).toFixed(0)} s`);
  const times: number[] = [];
  let first = 0;
  const missed: string[] = [];
  const questions = MEANT.flatMap(({ id, asked }) => asked.map((question) => ({ id, question })));
  for (const { id, question } of questions) {
    const found = await ask(question);
    times.push(found.ms);
    const at = found.results.findIndex((one) => one.id.outside === id);
    if (!at) first += 1;
    if (at < 0 || at > 2) missed.push(`${id} is ${at + 1 || 'not found'}: ${question}`);
  }
  const sorted = times.toSorted((a, b) => a - b);
  console.log(`${questions.length} questions: ${first} first, ${questions.length - missed.length} among the first three. ${sorted[sorted.length >> 1]!.toFixed(0)} ms each, at most ${sorted.at(-1)!.toFixed(0)} ms\n${missed.join('\n')}`);
  for (const pid of execFileSync('pgrep', ['-f', '--', `--host ${folder}`], { encoding: 'utf8' }).trim().split('\n')) {
    const [own, shared] = ['Pss_Anon', 'Pss_File'].map((what) => Number(new RegExp(`${what}: +(\\d+)`).exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))?.[1]) / 1000);
    console.log(`a llama-server at the socket ${/--host \S*\/(\w+)\.sock/.exec(readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' '))?.[1]}: ${own!.toFixed(0)} MB of its own, and ${shared!.toFixed(0)} MB as its share of the model`);
  }
  assert.ok(missed.length <= questions.length * (1 - RIGHT));
} finally {
  await store.kill();
  // What the store started goes with it only under systemd.
  try { execFileSync('pkill', ['-f', '--', `--host ${folder}`]); } catch { /* none was left */ }
  rmSync(folder, { recursive: true });
}
