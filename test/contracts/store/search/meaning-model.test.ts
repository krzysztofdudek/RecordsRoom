import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, watch, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type RequestListener } from 'node:http';
import { connect } from 'node:net';
import { getPriority, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after } from 'node:test';
import { modelOn, numbersOf, type Modelled, type Ollama } from '../../../../sim/ports/store/search/meaning-model.ts';
import { systemClock } from '../../../../src/both/time/adapters/clock/system.ts';
import { modelIn } from '../../../../src/store/search/adapters/meaning-model/server.ts';
import { LENGTH, likeness } from '../../../../src/store/search/domain/meaning.ts';
import type { MeaningModel } from '../../../../src/store/search/ports/meaning-model.ts';

type Published = Exclude<Modelled['published'], 'full'>;
/** Somebody who fetches the file finds `published`. `right` and `another` lie on this computer. */
type Side = { model: MeaningModel; right: string; another: string };
/** `address`: an Ollama there has the model `invented`. Nobody answers at `nobody`. */
type Elsewhere = { model: MeaningModel; address: string; nobody: () => Promise<string> };

function contract(side: string, make: (published: Published) => Promise<Side>, elsewhere: () => Promise<Elsewhere>) {
  test(`${side} model: an Ollama elsewhere says which bytes it has, counts each text in its place, and is away when nobody answers`, async () => {
    const { model, address, nobody } = await elsewhere();
    const there = { address, model: 'invented' };
    assert.deepEqual([await model.digestAt(there), await model.digestAt({ ...there, model: 'other' })], [{ digest: 'one' }, 'none']);
    const texts = ['The refunds wait for the audit.', 'x'.repeat(9_000), 'A crate stands on the quay.'];
    const said = await model.numbersAt(there, texts);
    assert.ok(typeof said !== 'string');
    const [one, none, other] = said.all;
    assert.deepEqual([one!.length, none, Math.abs(likeness(one!, one!) - 1) < 1e-4, likeness(one!, other!) < 0.6], [LENGTH, undefined, true, true]);
    const gone = { ...there, address: await nobody() };
    assert.deepEqual([await model.digestAt(gone), await model.numbersAt(gone, texts)], ['away', 'away']);
  });
  test(`${side} model: without its file it says nothing, and a file of the person's is held against the one that is needed`, async () => {
    const { model, right, another } = await make('here');
    assert.deepEqual([model.isHere(), await model.numbersOf(['The audit.'], 'counting')], [false, 'away']);
    assert.deepEqual([await model.bring(another), await model.bring(`${another} too`), model.isHere()], ['another', 'none', false]);
    assert.deepEqual([await model.bring(right), model.isHere()], ['here', true]);
    model.end();
  });
  test(`${side} model: each text has its numbers in its place, and one that it cannot take keeps nobody else's back`, async () => {
    const { model } = await make('here');
    assert.equal(await model.bring(), 'here');
    const texts = ['The refunds wait for the audit.', 'x'.repeat(9_000), 'For the audit the refunds wait.', 'A crate stands on the quay.'];
    const said = await model.numbersOf(texts, 'counting');
    assert.ok(said !== 'away');
    const [one, none, like, other] = said;
    assert.deepEqual([one!.length, none, Math.abs(likeness(one!, one!) - 1) < 1e-4], [LENGTH, undefined, true]);
    assert.ok(likeness(one!, like!) > 0.99 && likeness(one!, other!) < 0.6);
    model.end();
    // Whoever asks again starts it again.
    const again = await model.numbersOf([texts[3]!], 'question');
    assert.ok(again !== 'away' && likeness(again[0]!, other!) > 0.99);
    model.end();
  });
  test(`${side} model: a file that does not come, or is another one, is not kept`, async () => {
    for (const published of ['away', 'another'] as const) {
      const { model } = await make(published);
      assert.deepEqual([await model.bring(), model.isHere()], [published, false]);
    }
  });
}

contract('simulated', async (published) => {
  const it: Modelled = { isHere: false, published, files: { '/ada/right.gguf': 'here', '/ada/another.gguf': 'another' }, asked: [], fetched: 0, ends: 0 };
  return { model: modelOn(it), right: '/ada/right.gguf', another: '/ada/another.gguf' };
}, async () => {
  const there: Ollama = { name: 'invented', digest: 'one', asked: [] };
  return { model: modelOn({ isHere: false, published: 'here', files: {}, asked: [], fetched: 0, ends: 0, there }), address: 'https://mill.example', nobody: async () => { there.isAway = true; return 'https://mill.example'; } };
});

const folder = mkdtempSync(join(tmpdir(), 'model-'));
const servers: ReturnType<typeof createServer>[] = [];
const models: MeaningModel[] = [];
process.setMaxListeners(30);
after(() => {
  for (const one of models) one.end();
  for (const one of servers) one.close().closeAllConnections();
  rmSync(folder, { recursive: true });
});
const program = join(folder, 'llama-server');
writeFileSync(program, `#!/bin/sh\nexec "${process.execPath}" --disable-warning=ExperimentalWarning "${resolve('test/driver/model-server.ts')}" "$@"\n`, { mode: 0o755 });
const RIGHT = 'the numbers of an invented model'.repeat(4_000);
const [right, another] = [join(folder, 'right.gguf'), join(folder, 'another.gguf')];
writeFileSync(right, RIGHT);
writeFileSync(another, RIGHT.toUpperCase());
const needs = { name: 'invented', sum: createHash('sha256').update(RIGHT).digest('hex'), size: RIGHT.length };
const published = async (answers: RequestListener) => {
  const server = createServer(answers);
  servers.push(server);
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/model.gguf`;
};
const FROM: Record<Published, Promise<string>> = { here: published((_, answer) => { answer.end(RIGHT); }), another: published((_, answer) => { answer.end(RIGHT.slice(1)); }), away: published((_, answer) => { answer.writeHead(503).end(RIGHT); }) };
const real = (more: Partial<Parameters<typeof modelIn>[0]> = {}) => {
  const its = mkdtempSync(join(folder, 'its-'));
  const model = modelIn({ folder: its, program, clock: systemClock, needs, ...more });
  models.push(model);
  const noted = (what: string) => existsSync(join(its, what)) ? readFileSync(join(its, what), 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
  return { model, folder: its, right, another, noted };
};
/** Answers as an Ollama does, and keeps what it was sent. `breaks`: the code and the text that it answers with in place of numbers. */
async function ollamaThat(breaks: (input: string[]) => { code: number; says?: object; to?: string } | undefined = () => undefined) {
  const asked: { url: string; body: Record<string, unknown> }[] = [];
  const url = await published((ask, answer) => {
    let text = '';
    ask.setEncoding('utf8').on('data', (part) => { text += part; }).on('end', () => {
      const body = JSON.parse(text || '{}') as Record<string, unknown>;
      asked.push({ url: ask.url!, body });
      if (ask.url === '/api/tags') return void answer.end(JSON.stringify({ models: [{ name: 'invented:latest', digest: 'one' }] }));
      const input = body.input as string[];
      const broken = breaks(input) ?? (input.some((one) => one.length > 1024) ? { code: 400, says: { error: 'the input length exceeds the context length' } } : undefined);
      if (broken) return void answer.writeHead(broken.code, broken.to ? { location: broken.to } : {}).end(JSON.stringify(broken.says ?? {}));
      answer.end(JSON.stringify({ embeddings: input.map((one) => [...numbersOf(one)].map((n) => n * 2)), load_duration: 5e6 }));
    });
  });
  return { address: new URL(url).origin, asked, given: () => asked.filter(({ url }) => url === '/api/embed').map(({ body }) => (body.input as string[]).map((one) => one.length)) };
}
contract('real', async (which) => real({ from: await FROM[which] }), async () => {
  const { address } = await ollamaThat();
  // Port 9 of this computer, where nothing listens.
  return { model: real().model, address, nobody: async () => 'http://127.0.0.1:9' };
});

test('real model: an Ollama gets no more than the texts and how to count them, and of one that is too long the beginning', async () => {
  const { address, asked, given } = await ollamaThat();
  const there = { address, model: 'invented' };
  const { model } = real();
  assert.ok(await model.numbersAt(there, ['one']) !== 'away');
  assert.deepEqual(asked[0]!.body, { model: 'invented', input: ['one'], truncate: false, keep_alive: '1m', options: { num_ctx: 8192 } });
  const said = await model.numbersAt(there, ['one', 'x'.repeat(3_000)]);
  assert.ok(typeof said !== 'string' && said.all.every((one) => one?.length === LENGTH));
  assert.deepEqual(given().slice(1), [[3, 3_000], [1], [3], [3_000], [1_500], [750]]);
});
test('real model: an Ollama that breaks over every text is of no use, one that breaks over a single one keeps the others, and no text follows a redirect', async () => {
  const other = await ollamaThat();
  const broken = async (breaks: Parameters<typeof ollamaThat>[0], texts = ['one', 'two']) => {
    const said = await real().model.numbersAt({ address: (await ollamaThat(breaks)).address, model: 'invented' }, texts);
    return typeof said === 'string' ? said : said.all.map((one) => one !== undefined);
  };
  assert.deepEqual([await broken(() => ({ code: 500 })), await broken(() => ({ code: 404 })), await broken(() => ({ code: 307, to: `${other.address}/api/embed` }))], ['wrong', 'wrong', 'wrong']);
  assert.deepEqual([await broken((input) => input.some((one) => 'two'.startsWith(one)) ? { code: 500 } : undefined), other.asked], [[true, false], []]);
});
test('real model: a reply that is of no use is wrong, on either way, and not away', async () => {
  const replies = [[401, '{}'], [502, '<html>bad gateway</html>'], [200, '<html>some page</html>']] as const;
  const { model } = real();
  for (const [code, says] of replies) {
    const url = await published((_, answer) => { answer.writeHead(code).end(says); });
    const there = { address: new URL(url).origin, model: 'invented' };
    assert.equal(await model.digestAt(there), 'wrong', `${code}`);
    assert.equal(await model.numbersAt(there, ['one']), 'wrong', `${code}`);
  }
});
test('real model: an Ollama that stands still is given up, and so is one that the store ends', async () => {
  const { clock, due, open } = longWaits();
  const came: (() => void)[] = [];
  const url = await published(() => { came.shift()!(); });
  const { model } = real({ clock });
  const asks = async () => {
    const heard = new Promise<void>((done) => { came.push(done); });
    const said = model.numbersAt({ address: new URL(url).origin, model: 'invented' }, ['one']);
    await heard;
    return { said };
  };
  const first = await asks();
  assert.deepEqual(open(), [240_000]);
  due(240_000);
  assert.equal(await first.said, 'slow');
  const second = await asks();
  model.end();
  assert.equal(await second.said, 'away');
});

/** Its long waits come due when the test says so. */
function longWaits() {
  const waits = new Set<{ ms: number; run: () => void }>();
  return {
    clock: { now: systemClock.now, later: (ms: number, run: () => void) => {
      if (ms < 1_000) return systemClock.later(ms, run);
      const one = { ms, run };
      waits.add(one);
      return () => { waits.delete(one); };
    } },
    due: (ms: number) => { for (const one of [...waits]) if (one.ms === ms) { waits.delete(one); one.run(); } },
    open: () => [...waits].map(({ ms }) => ms).toSorted((a, b) => a - b),
  };
}
/** Once the program at this socket is gone. */
const goneAt = async (socket: string) => {
  const line = connect(socket);
  await once(line, 'connect');
  // One that is killed may reset the line, and that says the same.
  line.on('error', () => {});
  return new Promise((done) => { line.once('close', done); });
};

test('real model: a question has a program of its own, the one that counts comes last, and neither writes a log or can be called from elsewhere', async () => {
  const { clock, due, open } = longWaits();
  const { model, folder: its, noted } = real({ clock });
  await model.bring(right);
  await Promise.all([model.numbersOf(['one'], 'question'), model.numbersOf(['two'], 'counting'), model.numbersOf(['three'], 'question')]);
  const [[question, more], [counting]] = [noted('question.sock.started'), noted('counting.sock.started')];
  assert.equal(more, undefined, 'two questions at once are one start');
  for (const [{ given }, name] of [[question, 'question'], [counting, 'counting']]) {
    assert.deepEqual([given[1], given[given.indexOf('--host') + 1]], [join(its, `${needs.sum.slice(0, 12)}.gguf`), join(its, `${name}.sock`)]);
    for (const word of ['--embedding', '--log-disable', '--no-ui', '--no-slots', '--offline']) assert.ok(given.includes(word), word);
  }
  assert.deepEqual([getPriority(question.pid), getPriority(counting.pid), statSync(its).mode & 0o777], [0, 19, 0o700]);
  assert.deepEqual(open(), [120_000], 'only the one that counts goes when nobody asks');
  due(120_000);
  assert.deepEqual([(await model.numbersOf(['two'], 'counting')).length, noted('counting.sock.started').length, noted('question.sock.started').length], [1, 2, 1]);
});
test('real model: a program that breaks or stands still is started anew by the next text', async () => {
  const { clock, due, open } = longWaits();
  const { model, folder: its, noted } = real({ clock });
  await model.bring(right);
  assert.equal(await model.numbersOf(['breaks'], 'question'), 'away');
  const came = new Promise<void>((done) => { const looks = watch(its, () => { if (noted('question.sock.asked').length === 2) { looks.close(); done(); } }); });
  const asks = model.numbersOf(['stands still'], 'question');
  await came;
  assert.deepEqual(open(), [60_000]);
  due(60_000);
  assert.equal(await asks, 'away');
  assert.notEqual(await model.numbersOf(['one'], 'question'), 'away');
  assert.equal(noted('question.sock.started').length, 3);
});
test('real model: a text that is too long is counted by its beginning, and the others go alone', async () => {
  const { model, noted } = real();
  await model.bring(right);
  const said = await model.numbersOf(['one', 'x'.repeat(3_000)], 'counting');
  assert.ok(said !== 'away' && said.every((one) => one?.length === LENGTH));
  assert.deepEqual(noted('counting.sock.asked'), [[3, 3_000], [3], [3_000], [1_500], [750]]);
});
test('real model: when the memory gets short the counting ends first, then the questions too, and both come back', async () => {
  let free = 8e9;
  const { model, folder: its, noted } = real({ free: () => free });
  await model.bring(right);
  const both = async () => [await model.numbersOf(['one'], 'counting'), await model.numbersOf(['one'], 'question')].map((said) => said !== 'away');
  assert.deepEqual(await both(), [true, true]);
  const [counts, asks] = [goneAt(join(its, 'counting.sock')), goneAt(join(its, 'question.sock'))];
  free = 1.5e9;
  assert.deepEqual(await both(), [false, true]);
  free = 0.5e9;
  assert.deepEqual(await both(), [false, false]);
  free = 8e9;
  assert.deepEqual([await both(), ...['counting', 'question'].map((name) => noted(`${name}.sock.started`).length)], [[true, true], 2, 2]);
  await Promise.all([counts, asks]);
});
test('real model: the request says nothing of whoever fetches, and a file that was named at the installing is taken first', async () => {
  const asked: { path: string; headers: IncomingHttpHeaders }[] = [];
  const from = await published((ask, answer) => {
    asked.push({ path: ask.url!, headers: ask.headers });
    answer.end(RIGHT);
  });
  const first = real({ from, given: () => right });
  assert.deepEqual([await first.model.bring(), asked], ['here', []]);
  const second = real({ from, given: () => another });
  assert.deepEqual([await second.model.bring(), asked.map(({ path }) => path)], ['here', ['/model.gguf']]);
  const { host, connection, ...more } = asked[0]!.headers;
  assert.deepEqual(more, { accept: '*/*', 'accept-language': '*', 'sec-fetch-mode': 'cors', 'user-agent': 'node', 'accept-encoding': 'gzip, deflate' });
  assert.deepEqual([readdirSync(second.folder), readFileSync(another, 'utf8') === RIGHT.toUpperCase()], [[`${needs.sum.slice(0, 12)}.gguf`], true]);
});
test('real model: a file that stops on its way is given up, and what came of it goes', async () => {
  const { clock, due, open } = longWaits();
  let came = () => {};
  const began = new Promise<void>((done) => { came = done; });
  const from = await published((_, answer) => { answer.write(RIGHT.slice(0, 1_000), () => came()); });
  const { model, folder: its } = real({ clock, from });
  const said = model.bring();
  await began;
  assert.deepEqual(open(), [60_000]);
  due(60_000);
  assert.deepEqual([await said, model.isHere(), readdirSync(its)], ['away', false, []]);
});
test('real model: of a symbolic link the file that it leads to is taken', async () => {
  const link = join(folder, 'link.gguf');
  symlinkSync('right.gguf', link);
  const { model, folder: its } = real();
  assert.equal(await model.bring(link), 'here');
  assert.ok(lstatSync(join(its, `${needs.sum.slice(0, 12)}.gguf`)).isFile());
});
test('real model: what a program that was ended left of a file goes at the next start', () => {
  const first = real();
  writeFileSync(join(first.folder, 'fetched.half'), 'x');
  modelIn({ folder: first.folder, program, clock: systemClock, needs });
  assert.deepEqual(readdirSync(first.folder), []);
});
