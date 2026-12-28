import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { connect } from 'node:tls';
import { hasChosen } from './person.ts';
import { started } from './program.ts';
import { startedStore } from './store.ts';
import { openT3 } from './t3.ts';
import { startedTaker } from './taker.ts';

const CARD = { area: 1, name: 'Halden', agents_on: ['kestrel'], recognise: { folders: ['/work/returns'] } };
/** The clock of a program stands so many days ahead. */
const aheadBy = (days: number) => `const { now } = Date; Date.now = () => now() + ${days * 24 * 60 * 60_000}; globalThis.Date = new Proxy(Date, { construct: (of, given) => new of(...given.length ? given : [of.now()]) });`;
const moment = (n: number) => new Date(Date.parse('2026-12-15T08:30:00.000Z') + n * 60_000).toISOString();

/** harbor with its archive and kestrel with T3, both below this folder. What lies there already stays. */
export function openPair(folder: string) {
  const [archive, home] = [join(folder, 'archive'), join(folder, 'home')];
  const own = join(home, '.local/share/records-room');
  const running: { kill(): Promise<void> }[] = [];
  const run = <T extends { kill(): Promise<void> }>(one: T) => { running.push(one); return one; };
  for (const [cards, name] of [[join(archive, '.config/areas'), 'harbor'], [join(home, '.config/areas'), 'kestrel']] as const) {
    mkdirSync(cards, { recursive: true });
    writeFileSync(join(cards, 'This computer.txt'), `${name}\n`);
    writeFileSync(join(cards, 'Halden.json'), JSON.stringify(CARD));
  }
  // A store that lost its key does not start, and the key of a saved one is nobody's to read.
  if (!existsSync(join(archive, 'key.pem'))) writeFileSync(join(archive, 'key.pem'), generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  const areas = () => readdirSync(join(archive, 'areas')).map((name) => join(archive, 'areas', name));
  const rowsOf = (asks: string) => areas().flatMap((area) => readdirSync(join(area, 'records')).filter((name) => name.endsWith('.sqlite')).flatMap((name) => {
    const file = new DatabaseSync(join(area, 'records', name), { readOnly: true });
    const rows = file.prepare(asks).all();
    file.close();
    return rows;
  }));
  return {
    archive,
    own,
    areas,
    /** T3 has one thread with so many messages. */
    t3: (messages: number) => {
      const t3 = openT3(join(home, '.t3/userdata/statev2.sqlite'));
      t3.project('returns', 'Returns', '/work/returns');
      t3.put('threads', { thread_id: 'pilot', project_id: 'returns', title: 'The pilot', created_at: moment(0), updated_at: moment(messages), payload_json: '{}' });
      t3.put('runs', { run_id: 'run-1', thread_id: 'pilot', ordinal: 1, status: 'completed', requested_at: moment(0), completed_at: moment(1), payload_json: '{}' });
      for (let n = 1; n <= messages; n++) t3.put('messages', { message_id: `m${n}`, thread_id: 'pilot', run_id: 'run-1', role: 'user', streaming: 0, created_at: moment(n), updated_at: moment(n), payload_json: JSON.stringify({ id: `m${n}`, role: 'user', text: `Crate ${800_000 + n} stands on the ramp.`, createdBy: 'user', creationSource: 'web' }) });
      t3.close();
    },
    /** The taker looks while no store is there, and notes what waits. */
    looksAlone: async () => {
      const taker = run(startedTaker(home, 1, 20));
      const { waits } = await taker.noted(undefined, ({ heard }) => heard === 'away');
      await taker.kill();
      return Number(waits);
    },
    /** kestrel joins harbor, and the taker brings all it has. */
    brings: async () => {
      rmSync(join(archive, 'orders.sqlite'), { force: true });
      hasChosen(archive);
      const orders = new DatabaseSync(join(archive, 'orders.sqlite'));
      orders.exec('create table keys (key text primary key, name text not null, takenback text) strict');
      orders.prepare('insert into keys values (?, ?, null)').run(createPublicKey(readFileSync(join(own, 'key.pem'), 'utf8')).export({ type: 'spki', format: 'der' }).toString('base64'), 'kestrel');
      orders.close();
      const store = run(await startedStore(archive));
      const socket = connect({ port: store.port, host: '127.0.0.1', rejectUnauthorized: false });
      await once(socket, 'secureConnect');
      writeFileSync(join(own, 'store.pem'), `-----BEGIN CERTIFICATE-----\n${socket.getPeerCertificate().raw.toString('base64')}\n-----END CERTIFICATE-----\n`);
      socket.destroy();
      const taker = run(startedTaker(home, store.port, 20));
      await taker.noted(undefined, ({ heard, waits }) => heard === 'heard' && waits === 0);
      await taker.kill();
      await store.kill();
    },
    /** The writer packs the weeks that are over by a clock so many days ahead, and ends the index. */
    tidies: async (days = 0) => {
      const writer = run(started('src/store/programs/writer.ts', archive, { env: { NODE_OPTIONS: `--import data:text/javascript,${encodeURIComponent(aheadBy(days))}` } }));
      for (const [does, last] of [['tidy', 'tidied'], ['index', 'done']] as const) {
        for (let said: unknown; said !== last;) {
          writer.say({ n: 1, ask: { do: does } });
          const line = JSON.parse(await writer.next() ?? '{"n":1,"answer":"ended"}') as { n?: number; answer?: unknown };
          if (line.answer === 'ended') throw new Error('the writer ended');
          said = line.n ? line.answer : undefined;
        }
      }
      await writer.kill();
    },
    /** The databases that keep something, by their paths below this folder. */
    files: () => globSync(['archive/{places,state}.sqlite', 'archive/areas/**/*.sqlite', 'home/.local/share/records-room/waiting.sqlite'], { cwd: folder }).toSorted(),
    /** The ids of all pieces in the records. */
    held: () => rowsOf('select about from pieces order by number').map(({ about }) => (JSON.parse(String(about)) as { id: string }).id),
    /** The ids of those that stand in a packed week. */
    packed: () => rowsOf('select about from pieces where line is null and block in (select number from blocks) order by number').map(({ about }) => (JSON.parse(String(about)) as { id: string }).id),
    kill: async () => { for (const one of running) await one.kill(); },
  };
}
