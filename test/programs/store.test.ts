import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { connect as connectTls } from 'node:tls';
import { startedStore } from '../driver/store.ts';
import { archiveIn, CONFIG, homeOf, newArchive, OWN } from '../driver/home.ts';

type Shown = { key: string; cert: string };
/** Made by another program than ours, and with a name in it. */
const certified = (name: string, kind = 'ed25519'): Shown => {
  const both = execFileSync('openssl', ['req', '-x509', '-newkey', kind, ...kind === 'ec' ? ['-pkeyopt', 'ec_paramgen_curve:P-256'] : [], '-nodes', '-subj', `/CN=${name}`, '-keyout', '-', '-out', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const cut = both.indexOf('-----BEGIN CERTIFICATE');
  return { key: both.slice(0, cut), cert: both.slice(cut) };
};
/** The certificate of kestrel's key says that it is mill's. */
const [KESTREL, FINCH, WREN, ODD] = [certified('mill'), certified('finch'), certified('kestrel'), certified('kestrel', 'ec')] as [Shown, Shown, Shown, Shown];
const publicHalf = ({ cert }: Shown) => new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

const scratch = mkdtempSync(join(tmpdir(), 'store-'));
/** The folder of a store that knows two computers and has nothing yet. */
function archive(name: string) {
  const folder = newArchive(join(scratch, name), 'kestrel', { Halden: { agents_on: ['this computer', 'finch'] } });
  const orders = new DatabaseSync(join(folder, 'orders.sqlite'));
  orders.exec('create table keys (key text primary key, name text not null, takenback text) strict');
  for (const [shown, name, takenBack] of [[KESTREL, 'kestrel', null], [FINCH, 'finch', '2026-12-15T08:34:00.000Z']] as const) orders.prepare('insert into keys values (?, ?, ?)').run(publicHalf(shown), name, takenBack);
  orders.close();
  return folder;
}
const stores: { kill(): Promise<void> }[] = [];
const started = async (...given: Parameters<typeof startedStore>) => {
  const one = await startedStore(...given);
  stores.push(one);
  return one;
};
const folder = archive('first');
const store = await started(folder);
const sockets: Socket[] = [];
after(async () => {
  for (const one of sockets) one.destroy();
  await Promise.all(stores.map((one) => one.kill()));
  rmSync(scratch, { recursive: true, force: true });
});

/** `once` would fail over the error that comes before the end. */
const ended = (socket: Socket) => new Promise<void>((resolve) => { if (socket.closed) resolve(); else socket.once('close', () => resolve()); });
/** A line of TLS to the store. `all` is what comes back until the line ends. */
async function line(shown?: Shown, port = store.port) {
  const socket = connectTls({ ...shown, port, host: '127.0.0.1', rejectUnauthorized: false, minVersion: 'TLSv1.3' });
  sockets.push(socket);
  socket.on('error', () => { /* the store ended it, and `close` says so */ });
  let text = '';
  let heard = Promise.withResolvers<void>();
  const over = ended(socket);
  socket.setEncoding('utf8').on('data', (part) => {
    text += part;
    heard.resolve();
  });
  await once(socket, 'secureConnect');
  return {
    all: async () => { await over; return text; },
    /** What it answers to this, as JSON. The answers here are short enough to come in one part. */
    ask: async (sent: string) => {
      text = '';
      heard = Promise.withResolvers();
      socket.write(sent);
      await Promise.race([heard.promise, over]);
      return JSON.parse(text.slice(text.indexOf('\r\n\r\n')) || 'null');
    },
    say: (sent: string) => { socket.write(sent); },
  };
}
const post = (path: string, text: string, length = Buffer.byteLength(text)) => `POST ${path} HTTP/1.1\r\nhost: harbor\r\ncontent-length: ${length}\r\n\r\n${text}`;
const beat = () => post('/1/beat', JSON.stringify({ now: store.now(), computer: 'mill' }));
const bring = (...ids: string[]) => post('/1/bring', JSON.stringify({ computer: 'mill', things: ids.map((id) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', computer: 'mill', text: 'After the audit.' })) }));
/** What a store says to a beat before any night. */
const HEARD = { said: 'heard', safe: { begun: 0, gap: '' } };
const taken = (...ids: string[]) => ({ said: 'taken', things: ids.map(() => ({ said: 'here', area: 'Halden' })) });
const held = () => {
  const area = join(folder, 'areas', readdirSync(join(folder, 'areas'))[0]!, 'records');
  return readdirSync(area).filter((name) => name.endsWith('.sqlite')).flatMap((name) => {
    const file = new DatabaseSync(join(area, name), { readOnly: true });
    const rows = file.prepare('select about from pieces order by number').all() as { about: string }[];
    file.close();
    return rows.map(({ about }) => JSON.parse(about) as { id: string; computer: string });
  });
};

test('the key that a computer proved says who it is, whatever its certificate and its message say', async () => {
  const kestrel = await line(KESTREL);
  assert.deepEqual([await kestrel.ask(beat()), await kestrel.ask(bring('one')), await kestrel.ask(bring('one', 'two'))], [HEARD, taken('one'), taken('one', 'two')]);
  assert.deepEqual(held().map(({ id, computer }) => [id, computer]), [['one', 'kestrel'], ['two', 'kestrel']]);
});

test('whoever has no key hears the same, byte for byte, whatever they show and ask', async () => {
  const asked = [
    beat(), bring('three'), post('/1/beat', 'After the audit.'), post('/1/whiteboard', '{}'), post('/0/beat', '{}'), post('/1/bring', '{}', 1e9), 'POST /1/bring HTTP/1.1\r\nhost: harbor\r\ntransfer-encoding: chunked\r\n\r\n',
    // What Node would answer by itself, or in a way of its own.
    ...['GET', 'HEAD', 'OPTIONS', 'TRACE'].map((how) => `${how} / HTTP/1.1\r\nhost: harbor\r\n\r\n`), 'CONNECT harbor:443 HTTP/1.1\r\nhost: harbor\r\n\r\n',
    ...['', 'host: harbor\r\nhost: mill\r\n', 'expect: something\r\n', 'expect: 100-continue\r\ncontent-length: 9\r\n', 'connection: upgrade\r\nupgrade: websocket\r\n', 'connection: keep-alive\r\n', 'content-length: 1\r\ntransfer-encoding: chunked\r\n', 'content-length: one\r\n', 'no header\r\n', `long: ${'x'.repeat(20_000)}\r\n`].map((more) => `POST /1/beat HTTP/1.1\r\n${more}\r\n`),
    'GET / HTTP/1.0\r\n\r\n', 'GET / HTTP/9.9\r\n\r\n', 'PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n', 'After the audit.\r\n\r\n', `${beat()}${beat()}`, '\0'.repeat(100),
  ];
  const heard = async (shown?: Shown) => new Set(await Promise.all(asked.map(async (one) => {
    const to = await line(shown);
    to.say(one);
    return to.all();
  })));
  // One kind after the other, for the store keeps a hundred such lines at most.
  const [none, foreign, odd, takenBack] = [await heard(), await heard(WREN), await heard(ODD), await heard(FINCH)];
  const answer = (said: object) => new Set([`HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-length: ${JSON.stringify(said).length}\r\n\r\n${JSON.stringify(said)}`]);
  const stranger = answer({ said: 'no-key' });
  assert.deepEqual([none, foreign, odd, takenBack], [stranger, stranger, stranger, answer({ said: 'key-taken-back', at: '2026-12-15T08:34:00.000Z' })]);
  assert.ok(!held().some(({ id }) => id === 'three'));
});

test('a message that is none is refused, and the program goes on', async () => {
  const kestrel = await line(KESTREL);
  const none = { said: 'no-message' };
  const half = JSON.stringify({ things: [{ area: 'Halden', source: 'claude-code', place: 'returns', id: 'half', version: '1', text: null, names: null }] });
  assert.deepEqual([await kestrel.ask(beat()), await kestrel.ask(post('/1/bring', 'After the audit.')), await kestrel.ask(post('/1/bring', half)), await kestrel.ask(bring('one'))], [HEARD, none, { said: 'taken', things: [{ said: 'unreadable' }] }, taken('one')]);
  for (const [sent, said] of [[post('/1/bring', '{}', 1e9), 'too-long'], [post('/1/whiteboard', '{}'), 'no-message'], ['POST /1/beat HTTP/1.1\r\nhost: harbor\r\ntransfer-encoding: chunked\r\n\r\n', 'no-message']] as const) {
    const to = await line(KESTREL);
    to.say(sent);
    assert.ok((await to.all()).endsWith(`{"said":"${said}"}`));
  }
});

test('a text that is no UTF-8 is refused, for a sign put in its place would change it', async () => {
  const socket = connectTls({ ...KESTREL, port: store.port, host: '127.0.0.1', rejectUnauthorized: false });
  sockets.push(socket);
  const text = Buffer.concat([Buffer.from(`{"now":"${store.now()}","more":"`), Buffer.of(0xc3, 0x28), Buffer.from('"}')]);
  socket.write(Buffer.concat([Buffer.from(post('/1/beat', '', text.length)), text]));
  const [said] = await once(socket.setEncoding('utf8'), 'data');
  assert.ok(String(said).endsWith('{"said":"no-message"}'));
});

test('a second message before the answer to the first ends the line, and a line that breaks in the middle ends nothing else', async () => {
  const hasty = await line(KESTREL);
  await hasty.ask(beat());
  hasty.say(post('/1/bring', '', 5));
  hasty.say(`"one"${beat()}${beat()}`);
  await hasty.all();
  const broken = await line(KESTREL);
  await broken.ask(beat());
  broken.say(post('/1/bring', '{"things"', 500));
  for (const one of sockets.splice(0)) one.destroy();
  const next = await line(KESTREL);
  assert.deepEqual([await next.ask(beat()), await next.ask(bring('one'))], [HEARD, taken('one')]);
});

test('of too many lines that show no key the oldest is ended, and a computer comes through', async () => {
  const first = connect(store.port, '127.0.0.1');
  sockets.push(first);
  await once(first, 'connect');
  for (let n = 0; n < 100; n++) {
    const more = connect(store.port, '127.0.0.1');
    more.on('error', () => { /* ended by the store */ });
    sockets.push(more);
    await once(more, 'connect');
  }
  const kestrel = await line(KESTREL);
  assert.deepEqual(await kestrel.ask(beat()), HEARD);
  // On a line that is open still the handshake would go through.
  const late = connectTls({ socket: first, rejectUnauthorized: false });
  late.on('error', () => { /* it was ended */ });
  assert.equal(await Promise.race([once(late, 'secureConnect').then(() => 'open', () => 'ended'), ended(first).then(() => 'ended')]), 'ended');
});

test('of too many lines of one computer the oldest is ended', async () => {
  const first = await line(KESTREL);
  for (let n = 0; n < 19; n++) await line(KESTREL);
  const last = await line(KESTREL);
  // On a line that is open still the older one would hear that a newer one has spoken.
  assert.deepEqual([await last.ask(beat()), await first.ask(beat())], [HEARD, null]);
});

test('two lines that look the same from outside are two, and the end of one is not the end of the other', async () => {
  // As behind a forwarder that gives a port again before the store has heard that its last line ended.
  const { port } = await started(archive('one port'), "process.getBuiltinModule('node:net').Socket.prototype._getpeername = () => ({ address: '127.0.0.1', port: 1 });");
  const [none, kestrel] = [await line(undefined, port), await line(KESTREL, port)];
  assert.deepEqual([await none.ask(beat()), await kestrel.ask(beat())], [{ said: 'no-key' }, HEARD]);
  await none.all();
  assert.deepEqual(await kestrel.ask(bring('one')), taken('one'));
});

test('a store that has lost its key does not start, one that has lost its orders takes nothing in, and neither makes new ones', async () => {
  const own = archive('lost');
  const first = await started(own);
  const kestrel = await line(KESTREL, first.port);
  assert.deepEqual([await kestrel.ask(beat()), await kestrel.ask(bring('one'))], [HEARD, taken('one')]);
  await first.kill();
  const without = async (name: string) => {
    renameSync(join(own, name), join(scratch, name));
    const { log, kill, port } = await started(own);
    if (name === 'orders.sqlite') {
      const there = await line(KESTREL, port);
      assert.deepEqual(await there.ask(beat()), { said: 'no-key' });
    }
    await kill();
    const made = existsSync(join(own, name));
    renameSync(join(scratch, name), join(own, name));
    return [log[0]?.replace(/ \d+$/, ''), made];
  };
  assert.deepEqual([await without('key.pem'), await without('orders.sqlite')], [['the key of the store is gone', false], ['started', false]]);
  // A key that is gone before anything came in counts too.
  const empty = archive('lost early');
  await (await started(empty)).kill();
  rmSync(join(empty, 'key.pem'));
  assert.deepEqual((await started(empty)).log, ['the key of the store is gone']);
  // Also when nothing beside the archive says any more that it is of this computer.
  rmSync(join(empty, '../store.pem'));
  assert.deepEqual((await started(empty)).log, ['the key of the store is gone']);
});

test('a store whose whole archive is away does not begin a new one, in its own place or in one that a setting names', async () => {
  const [own, there, never] = [archive('moved'), join(scratch, 'big disk'), archive('never there')];
  const config = (of: string) => join(homeOf(of), CONFIG);
  const starts = async (of: string) => {
    const { log, kill } = await started(of);
    await kill();
    return log[0]?.replace(/ \d+$/, '');
  };
  assert.equal(await starts(own), 'started');
  renameSync(own, there);
  assert.deepEqual([await starts(own), existsSync(own)], ['the key of the store is gone', false]);
  mkdirSync(config(own));
  writeFileSync(join(config(own), 'archive.txt'), `${there}\n`);
  assert.equal(await starts(own), 'started');
  renameSync(there, `${there} away`);
  assert.deepEqual([await starts(own), existsSync(own), existsSync(there)], ['the key of the store is gone', false, false]);
  // An empty folder is where a disk is hung in, and a computer that joined another store had no archive.
  mkdirSync(there);
  assert.equal(await starts(own), 'the key of the store is gone');
  rmSync(never, { recursive: true });
  mkdirSync(join(homeOf(never), OWN), { recursive: true });
  assert.equal(await starts(never), 'started');
  assert.equal(never, archiveIn(homeOf(never)));
});

test('a first start that was cut short goes on', async () => {
  const own = archive('cut short');
  await (await started(own)).kill();
  rmSync(join(own, 'orders.sqlite'));
  const { log, port } = await started(own);
  assert.deepEqual(log, [`started ${port}`]);
});

test('the key of the store stands in no list of running programs', () => {
  const secret = readFileSync(join(folder, 'key.pem'), 'utf8').split('\n')[1]!;
  const running = execFileSync('ps', ['axeww', '-o', 'command'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.ok(secret.length > 40 && running.includes('programs/store.ts') && running.includes('programs/writer.ts'));
  assert.ok(!running.includes(secret));
});

test('after all of this the log holds one line, and no word that anybody sent', async () => {
  await store.kill();
  assert.deepEqual(store.log, [`started ${store.port}`]);
});
