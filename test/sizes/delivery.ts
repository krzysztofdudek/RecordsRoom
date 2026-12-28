// The longest deliveries through the shipped store and its writer, over the real line: what each program holds at its peak.
// The writer may take 500 MB. The store's 100 MB hold only while no long delivery comes in.
//   node test/sizes/delivery.ts [<bytes of the text>]
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tlsLine } from '../../src/both/line/adapters/store-line/tls.ts';
import { certificateOf, keyFrom, publicHalf } from '../../src/both/line/domain/certificate.ts';
import { deliveryOf, LONGEST_MESSAGE } from '../../src/both/line/domain/messages.ts';
import { written, type Thing } from '../../src/both/line/offers.ts';
import { ordersIn } from '../../src/store/person/adapters/orders/file.ts';
import { startedStore } from '../driver/store.ts';
import { hasChosen } from '../driver/person.ts';

const clock = { now: () => new Date().toISOString(), later: () => () => {} };
const MB = 1024 * 1024;
const MOST = { store: 400, writer: 500 };
/** Two computers bring the long ones, and eight others bring what always finds room beside them. */
const LONG = ['kestrel', 'mill'];
const SMALL = Array.from({ length: 8 }, (_, n) => `finch ${n}`);
const given = Number(process.argv[2] ?? 0);
const thing = (id: string, text: string): Thing => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text });
/** A text of this kind, as long as a delivery may be. */
const longest = (part: string) => {
  const room = (given || LONGEST_MESSAGE) - Buffer.byteLength(deliveryOf([thing('00', '')]));
  return part.repeat(Math.floor(room / (Buffer.byteLength(written(part)) - 3)));
};
const line = (text: string) => JSON.stringify({ type: 'user', uuid: 'one', message: { role: 'user', content: text } });
const KINDS: Record<string, () => string> = {
  'nothing': () => '',
  'a picture': () => longest('R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAAC'),
  'signs of two bytes': () => longest('\u017c\u00f3\u0142w, '),
  'quotes': () => longest('"'),
  'signs that break a line': () => longest('\u2028'),
  'one sign that makes all of it wide': () => `${longest('After the audit. ').slice(4)}\u017c`,
  'three million things in one delivery': () => '',
  'a line of Claude Code just under what is taken apart': () => line('After the audit. '.repeat(235_000)),
};
const peakOf = (pid: number) => Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))![1]) / 1024;

const scratch = mkdtempSync(join(tmpdir(), 'delivery-'));
const measured = await Promise.all(Object.entries(KINDS).map(async ([what, make], at) => {
  const folder = join(scratch, `${at}`);
  mkdirSync(join(folder, '.config/areas'), { recursive: true });
  writeFileSync(join(folder, '.config/areas/This computer.txt'), 'kestrel\n');
  writeFileSync(join(folder, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: [...LONG, ...SMALL] }));
  const computers = [...LONG, ...SMALL].map((name) => ({ name, key: keyFrom(randomBytes(32)) }));
  hasChosen(folder);
  const orders = ordersIn(folder);
  for (const { name, key } of computers) await orders.give(name, publicHalf(key));
  orders.close();
  const store = await startedStore(folder);
  try {
    const cert = certificateOf(readFileSync(join(folder, 'key.pem'), 'utf8'));
    const text = make();
    let slowest = 0;
    const said = new Set<string>();
    // All at once, four times each, so that what is no longer needed has to go in between.
    await Promise.all(computers.map(async ({ name, key }) => {
      const to = tlsLine({ host: '127.0.0.1', port: store.port, key, store: cert, clock });
      await to.beat(clock.now());
      for (let n = 0; n < 4; n++) {
        const began = performance.now();
        const things = what.startsWith('three') ? Array(3_000_000).fill({}) : [{ ...thing(`${n}`, LONG.includes(name) ? text : text.slice(0, 300_000)), place: name }];
        let heard = await to.bring(things);
        while (heard.said === 'later') heard = await to.bring(things);
        said.add(heard.said === 'taken' ? heard.things.map((one) => one.said).join() : heard.said);
        slowest = Math.max(slowest, performance.now() - began);
      }
    }));
    const [writer] = readFileSync(`/proc/${store.pid}/task/${store.pid}/children`, 'utf8').trim().split(' ').map(Number);
    const peaks = { store: peakOf(store.pid), writer: peakOf(writer!) };
    console.log(`${what}, ${(Buffer.byteLength(text) / MB).toFixed(1)} MB: store ${peaks.store.toFixed(0)} MB, writer ${peaks.writer.toFixed(0)} MB, ${(slowest / 1000).toFixed(2)} s at most, ${[...said].join(' ')}`);
    return peaks.store < MOST.store && peaks.writer < MOST.writer && said.size === 1 && said.has(what.startsWith('three') ? 'no-message' : 'here');
  } finally {
    await store.kill();
  }
}));
rmSync(scratch, { recursive: true, force: true });
process.exitCode = measured.every(Boolean) ? 0 : 1;
