import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import { Socket, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, type TestContext } from 'node:test';
import { networkTo, type Break } from '../../../../sim/ports/both/line/store-line.ts';
import { seededChance } from '../../../../sim/ports/both/time/chance.ts';
import { movedTime } from '../../../../sim/ports/both/time/clock.ts';
import { signOf } from '../../../../src/both/areas/offers.ts';
import { keyIn } from '../../../../src/both/line/adapters/store-line/key.ts';
import { tlsLine } from '../../../../src/both/line/adapters/store-line/tls.ts';
import { certificateOf, keyFrom, publicHalf } from '../../../../src/both/line/domain/certificate.ts';
import { LONGEST_MESSAGE, PATIENCE, TO_A_MESSAGE, type Said } from '../../../../src/both/line/domain/messages.ts';
import type { StoreLine } from '../../../../src/both/line/ports/store-line.ts';
import { ordersIn } from '../../../../src/store/person/adapters/orders/file.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import { startedStore } from '../../../driver/store.ts';
import { newArchive } from '../../../driver/home.ts';

const NOW = '2026-12-15T08:30:00.000Z';
const SAVED = JSON.parse(readFileSync(new URL('../../../saved-messages/1.json', import.meta.url), 'utf8'));
const thing = (id: string, text = 'After the audit.') => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text });
const HERE = { said: 'taken', things: [{ said: 'here', area: 'Halden' }] };

/** What came in whole at the store's end, and on which of its lines. */
type Seen = { line: number; path: string; text: string };
/** What the store's end does with a message: it says this, and ends the line after the `last` one, or nothing at all. */
type Does = (path: string, text: string) => { said: Said; last: boolean } | 'nothing';
const willing: Does = (path, text) => ({ said: path === '/1/beat' ? { said: 'heard' } : { said: 'taken', things: JSON.parse(text).things.map(() => ({ said: 'here', area: 'Halden' })) }, last: false });
/** `goes`: the rest of a `slow` message leaves the computer. */
type Side = { line: StoreLine; seen: Seen[]; begun: Promise<void>; came(): Promise<void>; goes(): void; pass(ms: number): Promise<void> };
type Given = { t: TestContext; how?: Break; does?: Does };

/** What each break sounds like, and whether the message came in whole. */
const BREAKS: { how: Break; said: string; came: boolean }[] = [
  { how: 'refused', said: 'away', came: false },
  { how: 'no way there', said: 'away', came: false },
  { how: 'no such name', said: 'away', came: false },
  { how: 'wrong key', said: 'stranger', came: false },
  { how: 'before', said: 'away', came: false },
  { how: 'after', said: 'away', came: true },
  { how: 'half', said: 'away', came: true },
  { how: 'garbled', said: 'away', came: true },
];

function contract(side: string, make: (given: Given) => Promise<Side>) {
  test(`${side} store-line: a beat and what follows it go over one line, as the saved messages say`, async (t) => {
    const at = await make({ t, does: (path) => ({ said: SAVED[path].answer, last: false }) });
    const [beat, bring, file] = [SAVED['/1/beat'], SAVED['/1/bring'], SAVED['/1/file']];
    assert.deepEqual([await at.line.beat(beat.text.now), await at.line.bring(bring.text.things), await at.line.file(file.text)], [beat.answer, bring.answer, file.answer]);
    assert.deepEqual(at.seen.map(({ line, path, text }) => [line, path, JSON.parse(text)]), [[1, '/1/beat', beat.text], [1, '/1/bring', bring.text], [1, '/1/file', file.text]]);
  });
  test(`${side} store-line: a beat says the trouble of its computer when there is any`, async (t) => {
    const at = await make({ t });
    const trouble = { ofNoArea: [{ folder: '~/garden', conversations: 2 }], unsure: [], noFolder: 1, missing: ['claude-code'], tooLong: 1, unread: 0, lostFrom: '2026-12-19' };
    await at.line.beat(NOW, trouble);
    await at.line.beat(NOW);
    assert.deepEqual(at.seen.map(({ text }) => JSON.parse(text)), [{ now: NOW, trouble }, { now: NOW }]);
  });
  test(`${side} line: how far all is safe is heard with a beat, and what is no moment, or comes from a store that says none, is none`, async (t) => {
    const safe = { begun: 3, gap: '', upTo: 2 };
    const said = [{ said: 'heard', safe } as const, { said: 'heard', safe: { begun: -1, gap: '' } } as const, { said: 'heard' } as const];
    let n = 0;
    const at = await make({ t, does: () => ({ said: said[n++]!, last: false }) });
    assert.deepEqual([await at.line.beat(NOW), await at.line.beat(NOW), await at.line.beat(NOW)], [said[0], { said: 'heard' }, said[2]]);
  });
  test(`${side} store-line: a beat names the marks of what an older archive handed over, and hears which of them are gone, and a thing that is here comes back with its own`, async (t) => {
    const said = { said: 'taken' as const, things: [{ said: 'here' as const, area: 'Halden', mark: '3f9c' }] };
    const at = await make({ t, does: (path) => ({ said: path === '/1/beat' ? { said: 'heard', lacks: ['3f9c'] } : said, last: false }) });
    assert.deepEqual([await at.line.beat(NOW, undefined, undefined, undefined, ['3f9c', '7a']), await at.line.bring([thing('one')])], [{ said: 'heard', lacks: ['3f9c'] }, said]);
    assert.deepEqual(JSON.parse(at.seen[0]!.text), { now: NOW, marks: ['3f9c', '7a'] });
  });
  test(`${side} store-line: a beat says how far each area is, a question goes with its names, and its answer comes back whole`, async (t) => {
    const answer = { area: 'Halden', looked: 'through', results: [], lines: ['Looked through Halden up to 15 December 2026, 09:30.'] };
    const at = await make({ t, does: (path) => ({ said: path === '/1/beat' ? { said: 'heard' } : { said: 'answered', answer }, last: false }) });
    const areas = [{ area: 'Halden', upTo: NOW, waits: 2 }];
    const question = { area: 'Halden', conversations: [{ source: 't3', place: 'scanner' }], zone: 'Europe/Berlin', day: '2026-12-15', question: { words: ['audit'] } };
    assert.deepEqual([await at.line.beat(NOW, undefined, areas), await at.line.ask(question)], [{ said: 'heard' }, { said: 'answered', answer }]);
    assert.deepEqual(at.seen.map(({ path, text }) => [path, JSON.parse(text)]), [['/1/beat', { now: NOW, areas }], ['/1/ask', question]]);
  });
  test(`${side} store-line: an answer without the lines to print is none`, async (t) => {
    const at = await make({ t, does: () => ({ said: { said: 'answered', answer: { results: [] } } as unknown as Said, last: false }) });
    assert.deepEqual(await at.line.ask({ area: 'Halden', conversations: [], zone: 'UTC', day: '2026-12-15', question: {} }), { said: 'away' });
  });
  test(`${side} store-line: one message goes out after the other, also when nobody waits`, async (t) => {
    const at = await make({ t });
    assert.deepEqual(await Promise.all([at.line.beat(NOW), at.line.bring([thing('one')]), at.line.bring([thing('two')])]), [{ said: 'heard' }, HERE, HERE]);
    assert.deepEqual(at.seen.map(({ line, path }) => `${line} ${path}`), ['1 /1/beat', '1 /1/bring', '1 /1/bring']);
  });
  for (const { how, said, came } of BREAKS) {
    test(`${side} store-line: ${how}`, async (t) => {
      const at = await make({ t, how });
      assert.deepEqual([await at.line.bring([thing('one')]), at.seen.length], [{ said }, Number(came)]);
    });
  }
  for (const how of ['before', 'after', 'half'] as const) {
    test(`${side} store-line: the next message after a line that broke goes over a new one: ${how}`, async (t) => {
      const at = await make({ t, how });
      await at.line.beat(NOW);
      assert.deepEqual([await at.line.beat(NOW), at.seen.at(-1)?.line], [{ said: 'heard' }, 2]);
    });
  }
  test(`${side} store-line: no answer is away after the patience of a computer, and the next message goes over a new line`, async (t) => {
    let silent = true;
    const at = await make({ t, does: (path, text) => silent ? 'nothing' : willing(path, text) });
    let heard: unknown;
    const first = at.line.beat(NOW).then((said) => { heard = said; });
    await at.came();
    await at.pass(PATIENCE - 1);
    assert.equal(heard, undefined);
    await at.pass(1);
    await first;
    silent = false;
    assert.deepEqual([heard, await at.line.beat(NOW), at.seen.map(({ line }) => line)], [{ said: 'away' }, { said: 'heard' }, [1, 2]]);
  });
  test(`${side} store-line: a long message may need longer to leave than the patience for its answer`, async (t) => {
    const at = await make({ t, how: 'slow' });
    const sent = at.line.bring([thing('one', 'x'.repeat(10_000_000))]);
    await at.begun;
    await at.pass(TO_A_MESSAGE - 1);
    at.goes();
    assert.deepEqual(await sent, HERE);
  });
  test(`${side} store-line: a message that never leaves is away, and the next one goes over a new line`, async (t) => {
    const at = await make({ t, how: 'slow' });
    const sent = at.line.bring([thing('one', 'x'.repeat(10_000_000))]);
    await at.begun;
    await at.pass(TO_A_MESSAGE);
    assert.deepEqual([await sent, await at.line.beat(NOW), at.seen.map(({ line }) => line)], [{ said: 'away' }, { said: 'heard' }, [2]]);
  });
  test(`${side} store-line: an answer that the store gives while it ends the line is heard, and the next message goes over a new one`, async (t) => {
    const at = await make({ t, does: () => ({ said: { said: 'key-taken-back', at: NOW }, last: true }) });
    assert.deepEqual([await at.line.beat(NOW), await at.line.beat(NOW), at.seen.map(({ line }) => line)], [{ said: 'key-taken-back', at: NOW }, { said: 'key-taken-back', at: NOW }, [1, 2]]);
  });
  const none: Record<string, unknown> = {
    'nothing': null, 'a word nobody knows': { said: 'welcome' }, 'a word for a thing': { said: 'here' }, 'no word for a thing': { said: 'taken' }, 'one word too few': { said: 'taken', things: [] },
    'one too many': { said: 'taken', things: [{ said: 'here' }, { said: 'here' }] }, 'a good word and a wrong one': { said: 'taken', things: [{ said: 'here' }, { said: 'heard' }] }, 'a thing nobody knows a word for': { said: 'taken', things: [{ said: 'heard' }] }, 'no number': { said: 'clock-off', ahead: 'far' }, 'no moment': { said: 'key-taken-back' }, 'a moment in words': { said: 'key-taken-back', at: 'on Tuesday' }, 'half a byte': { said: 'parts', upTo: 1.5 },
  };
  for (const [what, said] of Object.entries(none)) {
    test(`${side} store-line: what is no answer to this message is away: ${what}`, async (t) => {
      const at = await make({ t, does: () => ({ said: said as Said, last: false }) });
      assert.deepEqual(await at.line.bring([thing('one')]), { said: 'away' });
    });
  }
  test(`${side} store-line: how far the clock is off is heard`, async (t) => {
    const at = await make({ t, does: () => ({ said: { said: 'clock-off', ahead: -301_000 }, last: false }) });
    assert.deepEqual(await at.line.beat(NOW), { said: 'clock-off', ahead: -301_000 });
  });
  test(`${side} store-line: what the store opens is heard as it says it, and what has another form is left out`, async (t) => {
    const opens = { brings: [{ area: 'Halden', kinds: ['t3'] }], reads: ['Halden', 'Studio'] };
    const says: unknown[] = [{ said: 'heard', opens }, { said: 'clock-off', ahead: 301_000, opens }, { said: 'heard', opens: { brings: [...opens.brings, 7, { area: 'Studio' }, { area: 7, kinds: [] }, { area: 'Studio', kinds: 't3' }], reads: ['Halden', 7, 'Studio', null] } }, { said: 'heard', opens: { brings: opens.brings } }, { said: 'heard', opens: 'all' }];
    const at = await make({ t, does: () => ({ said: says.shift() as Said, last: false }) });
    const heard = [];
    for (let n = 0; n < 5; n++) heard.push(await at.line.beat(NOW, undefined, []));
    assert.deepEqual(heard, [{ said: 'heard', opens }, { said: 'clock-off', ahead: 301_000, opens }, { said: 'heard', opens }, { said: 'heard' }, { said: 'heard' }]);
  });
  test(`${side} store-line: the longest message goes, and one byte more is too long and is not sent`, async (t) => {
    const at = await make({ t });
    const room = LONGEST_MESSAGE - Buffer.byteLength(`${JSON.stringify({ things: [thing('one', '')] })}\n`);
    assert.deepEqual([await at.line.bring([thing('one', 'x'.repeat(room))]), at.seen.length], [HERE, 1]);
    assert.deepEqual([await at.line.bring([thing('one', 'x'.repeat(room + 1))]), at.seen.length], [{ said: 'too-long' }, 1]);
    assert.deepEqual(await at.line.bring([thing('one')]), HERE);
  });
}

/** What came in, and a way to wait for the next. */
function watched() {
  const seen: Seen[] = [];
  let next = Promise.withResolvers<void>();
  return {
    seen,
    came: () => next.promise,
    saw: (one: Seen) => {
      seen.push(one);
      next.resolve();
      next = Promise.withResolvers();
    },
  };
}

contract('simulated', async ({ how, does = willing }) => {
  const { seen, came, saw } = watched();
  const time = movedTime();
  let lines = 0;
  const begun = Promise.withResolvers<void>();
  const line = networkTo({
    open: () => {
      const mine = ++lines;
      return {
        shows: () => {},
        closed: () => {},
        message: async (path, _length, read) => {
          begun.resolve();
          const said = await read();
          if (said === 'cut') return null;
          saw({ line: mine, path, text: said.text });
          const reply = does(path, said.text);
          return reply === 'nothing' ? new Promise(() => {}) : reply;
        },
      };
    },
  }, 'a key', time.clock(NOW));
  if (how) line.breaks(how);
  return { line, seen, begun: begun.promise, came, goes: line.arrive, pass: (ms) => time.pass(ms) };
});

const [harbor, kestrel, stranger] = ['harbor', 'kestrel', 'stranger'].map((name) => keyFrom(seededChance(name).bytes(32))) as [string, string, string];
/** Somebody at the store's end who breaks its next line in this way. */
async function standIn(t: TestContext, does: Does, how?: Break) {
  const { seen, came, saw } = watched();
  const lines = new Map<number, number>();
  let next = how;
  const [begun, goes] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
  const breaks: Partial<Record<Break, (answer: ServerResponse) => void>> = {
    after: (answer) => { answer.socket?.destroy(); },
    half: (answer) => { answer.writeHead(200, { 'content-length': 16 }).write('{"said":', () => answer.socket?.destroy()); },
    garbled: (answer) => { answer.end('Not found'); },
  };
  const server = createServer({ key: harbor, cert: certificateOf(harbor), requestCert: true, rejectUnauthorized: false, minVersion: 'TLSv1.3' }, async (question, answer) => {
    const from = question.socket.remotePort!;
    if (!lines.has(from)) lines.set(from, lines.size + 1);
    const now = next;
    next = undefined;
    if (now === 'before') return void question.socket.destroy();
    begun.resolve();
    // What nobody reads here stays with the computer, but for the little that the system holds.
    if (now === 'slow') await goes.promise;
    let text = '';
    for await (const part of question.setEncoding('utf8')) text += part;
    saw({ line: lines.get(from)!, path: question.url!, text });
    const broken = now && breaks[now];
    if (broken) return broken(answer);
    const reply = does(question.url!, text);
    if (reply === 'nothing') return;
    if (reply.last) answer.setHeader('connection', 'close');
    answer.end(JSON.stringify(reply.said));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const shut = () => {
    server.closeAllConnections();
    server.close();
  };
  t.after(shut);
  return { port: (server.address() as AddressInfo).port, seen, begun: begun.promise, came, goes: goes.resolve, shut, server };
}

contract('real', async ({ t, how, does = willing }) => {
  const { port, seen, begun, came, goes, shut, server } = await standIn(t, does, how);
  const time = movedTime();
  if (how === 'refused') {
    shut();
    await once(server, 'close');
  }
  // No address on every computer leads nowhere, so the system's answer is put in place of the system.
  if (how === 'no way there') t.mock.method(Socket.prototype, 'connect', function (this: Socket) { return this.destroy(Object.assign(new Error('no way there'), { code: 'EHOSTUNREACH' })); });
  // A name with an empty part is none, and nobody has to be asked for it.
  const host = how === 'no such name' ? 'harbor..invalid' : '127.0.0.1';
  const line = tlsLine({ host, port, key: kestrel, store: certificateOf(how === 'wrong key' ? stranger : harbor), clock: time.clock(NOW) });
  return { line, seen, begun, came, goes, pass: (ms) => time.pass(ms) };
});

const scratch = mkdtempSync(join(tmpdir(), 'store-line-'));
const stores: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of stores) await one.kill();
  rmSync(scratch, { recursive: true, force: true });
});

test('real store-line: a key is made once, only its owner reads it, and the next start finds the same', () => {
  const folder = join(scratch, 'own/key');
  const key = keyIn(folder, seededChance('7'));
  assert.equal(keyIn(folder, seededChance('8')), key);
  assert.deepEqual([statSync(join(folder, 'key.pem')).mode & 0o777, statSync(folder).mode & 0o777, readdirSync(folder)], [0o600, 0o700, ['key.pem']]);
});

test('real store-line: of two programs that make the key at once the first one counts for both', () => {
  const folder = join(scratch, 'at once');
  let first = '';
  const slow = { bytes: () => {
    first = keyIn(folder, seededChance('7'));
    return seededChance('8').bytes(32);
  } };
  assert.equal(keyIn(folder, slow), first);
  assert.deepEqual(readdirSync(folder), ['key.pem']);
});

test('real store-line: a key that cannot be read is no reason to make another', () => {
  const folder = join(scratch, 'torn');
  mkdirSync(folder);
  writeFileSync(join(folder, 'key.pem'), '');
  assert.throws(() => certificateOf(keyIn(folder, seededChance('7'))));
  assert.equal(readFileSync(join(folder, 'key.pem'), 'utf8'), '');
});

test('real store-line: the same key gives the same certificate, and another key another one', () => {
  assert.equal(certificateOf(harbor), certificateOf(harbor));
  assert.notEqual(certificateOf(harbor), certificateOf(kestrel));
});

test('real store-line: with the shipped store a delivery sent twice is here twice and stands once, also after a kill', async () => {
  const folder = newArchive(join(scratch, 'archive'), 'kestrel', { Halden: { agents_on: ['this computer'] } });
  const orders = ordersIn(folder);
  await orders.give('kestrel', publicHalf(kestrel));
  orders.close();
  const heard = [];
  for (let start = 0; start < 2; start++) {
    const store = await startedStore(folder);
    stores.push(store);
    const to = tlsLine({ host: '127.0.0.1', port: store.port, key: kestrel, store: certificateOf(readFileSync(join(folder, 'key.pem'), 'utf8')), clock: movedTime().clock(NOW) });
    heard.push(await to.bring([thing('one')]), await to.beat(store.now()), await to.bring([thing('one')]), await to.bring([thing('one')]));
    const asked = await to.ask({ area: 'Halden', conversations: [{ source: 'claude-code', place: 'returns' }], zone: 'UTC', day: NOW.slice(0, 10), question: { words: ['audit'] } });
    heard.push(asked.said === 'answered' && typeof asked.answer.looked === 'string' ? asked.answer.area : asked);
    await store.kill();
  }
  const each = [{ said: 'beat-first' }, { said: 'heard', safe: { begun: 0, gap: '' } }, HERE, HERE, 'Halden'];
  assert.deepEqual(heard, [...each, ...each]);
  const records = recordsIn(folder);
  const held = await records.notedAfter(signOf('Halden'), 0, 10);
  records.close();
  assert.deepEqual(held.map((one) => [one.id, one.computer]), [['one', 'kestrel']]);
});
