import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createInterface } from 'node:readline';
import test, { after } from 'node:test';
import { started } from '../driver/program.ts';
import { archiveIn, CONFIG, homeOf, named, newArchive } from '../driver/home.ts';

const made: string[] = [];
const CARD = { Halden: { agents_on: ['this computer'] } };
const archive = (isNew = false) => {
  const home = mkdtempSync(join(tmpdir(), 'programs-'));
  made.push(home);
  if (!isNew) return newArchive(home, 'kestrel', CARD);
  named(home, 'kestrel', CARD);
  mkdirSync(archiveIn(home), { recursive: true });
  return archiveIn(home);
};
const folder = archive();

const running: { kill(): Promise<void> }[] = [];
after(async () => {
  for (const one of running) await one.kill();
  for (const one of made) rmSync(one, { recursive: true, force: true });
});
const start = (name: string, given: { env?: Record<string, string>; limit?: number } = {}, on = folder) => {
  const program = name.includes('/') ? started(name, on, given) : started(`src/store/programs/${name}.ts`, homeOf(on), given);
  running.push(program);
  return program;
};

const thing = (id: string, text = 'After the audit.') => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text });
const take = (n: number, id: string, text?: string) => ({ n, ask: { do: 'take', computer: 'kestrel', things: [thing(id, text)] } });
const HERE = [{ said: 'here', area: 'Halden' }];
const said = async (program: ReturnType<typeof start>) => JSON.parse(await program.next() ?? 'null') as { told?: { cards: { name: string }[] }; n?: number; answer?: { said: string; area?: string }[] } | null;
/** The writer tells before each answer. */
const answer = async (program: ReturnType<typeof start>) => {
  let line = await said(program);
  while (line?.told) line = await said(program);
  return line;
};
const recordsOf = (on: string) => join(on, 'areas', readdirSync(join(on, 'areas'))[0]!, 'records');
const held = (on = folder) => {
  const area = recordsOf(on);
  return readdirSync(area).filter((name) => name.endsWith('.sqlite')).flatMap((name) => {
    const file = new DatabaseSync(join(area, name), { readOnly: true });
    const rows = file.prepare('select about from pieces order by number').all() as { about: string }[];
    file.close();
    return rows.map(({ about }) => (JSON.parse(about) as { id: string }).id);
  });
};

test('the shipped writer is told, takes, is killed, starts again, and what it said is here is there', async () => {
  const first = start('writer');
  assert.deepEqual((await said(first))?.told?.cards.map(({ name }) => name), ['Halden']);
  first.say(take(1, 'one'));
  assert.deepEqual(await answer(first), { n: 1, answer: HERE });
  await first.kill();
  assert.deepEqual(held(), ['one']);
  const again = start('writer');
  again.say(take(2, 'one'));
  again.say(take(3, 'two'));
  assert.deepEqual([await answer(again), await answer(again)], [{ n: 2, answer: HERE }, { n: 3, answer: HERE }]);
  await again.kill();
  assert.deepEqual(held(), ['one', 'two']);
});

test('a second writer on the same folder ends without taking anything, and the first goes on', async () => {
  const first = start('writer');
  await said(first);
  const second = start('writer');
  // One at a time: a second writer that was let in says something else first, and then waits for a line.
  assert.equal(await second.next(), '{"log":"a call failed"}');
  assert.equal(await second.next(), undefined);
  first.say(take(1, 'three'));
  assert.deepEqual(await answer(first), { n: 1, answer: HERE });
  await first.kill();
});

test('a writer that starts while the disk of a named archive is away ends, and begins nothing in its place', async () => {
  const on = archive();
  const away = join(homeOf(on), 'big disk');
  mkdirSync(join(homeOf(on), CONFIG), { recursive: true });
  writeFileSync(join(homeOf(on), CONFIG, 'archive.txt'), `${away}\n`);
  const writer = start('writer', {}, on);
  assert.deepEqual([await writer.next(), await writer.next()], ['{"log":"a call failed"}', undefined]);
  assert.ok(!existsSync(away));
});

test('a writer whose disk ends in the middle of a write says nothing is here, and the next one takes it once', async () => {
  const short = start('writer', { limit: 2048 });
  await said(short);
  const big = 'x'.repeat(3_000_000);
  short.say(take(1, 'big', big));
  assert.notEqual((await answer(short))?.answer?.[0]?.said, 'here');
  await short.kill();
  assert.ok(!held().includes('big'));
  const again = start('writer');
  again.say(take(2, 'big', big));
  assert.deepEqual(await answer(again), { n: 2, answer: HERE });
  await again.kill();
  assert.equal(held().filter((id) => id === 'big').length, 1);
});

/** One byte in the middle of a file is another one. */
const change = (path: string) => {
  const bytes = readFileSync(path);
  bytes[bytes.length >> 1]! ^= 255;
  writeFileSync(path, bytes);
};
/** What can happen to the only week of an area while no writer is there. `before` is the file as it was after the first thing. */
const LOSSES: Record<string, (week: string, before: string) => void> = {
  'one byte of its journal is changed': (week) => change(`${week}-wal`),
  'an older one lies in its place': (week, before) => { for (const more of ['', '-wal', '-shm']) if (existsSync(`${before}${more}`)) cpSync(`${before}${more}`, `${week}${more}`); else rmSync(`${week}${more}`, { force: true }); },
  'nothing in it can be read': (week) => writeFileSync(week, 'x'.repeat(8192)),
  'the folder of all areas is gone': (week) => rmSync(join(week, '../../..'), { recursive: true }),
};
for (const [what, lose] of Object.entries(LOSSES)) {
  test(`a week of which something was lost takes it in again when it is brought again: ${what}`, async () => {
    const on = archive();
    const first = start('writer', {}, on);
    const all = ['one', 'two', 'three'];
    first.say(take(1, 'one'));
    await answer(first);
    const week = join(recordsOf(on), readdirSync(recordsOf(on)).find((name) => name.endsWith('.sqlite'))!);
    for (const more of ['', '-wal']) cpSync(`${week}${more}`, join(on, `before${more}`));
    for (const id of ['two', 'three']) {
      first.say(take(1, id));
      await answer(first);
    }
    await first.kill();
    lose(week, join(on, 'before'));
    const again = start('writer', {}, on);
    for (const id of all) {
      again.say(take(2, id));
      assert.deepEqual(await answer(again), { n: 2, answer: HERE });
    }
    await again.kill();
    if (what.startsWith('nothing')) rmSync(week);
    assert.deepEqual(held(on).toSorted(), all.toSorted());
  });
}

for (const stays of [[], ['-wal'], ['-shm'], ['-wal', '-shm']]) {
  test(`a week that is gone holds everything once when it is brought again: ${stays.join(' and ') || 'nothing'} of it stays`, async () => {
    const things = ['one', 'two', 'three'].map((id) => [id, id.repeat(700_000)] as const);
    const on = archive();
    const bring = async () => {
      const writer = start('writer', {}, on);
      for (const [id, text] of things) {
        writer.say(take(1, id, text));
        assert.deepEqual(await answer(writer), { n: 1, answer: HERE });
      }
      await writer.kill();
    };
    await bring();
    const week = join(recordsOf(on), readdirSync(recordsOf(on)).find((name) => name.endsWith('.sqlite'))!);
    for (const more of ['', '-wal', '-shm']) if (!stays.includes(more)) rmSync(`${week}${more}`);
    await bring();
    const file = new DatabaseSync(week);
    const rows = file.prepare('select about, line from pieces order by number').all() as { about: string; line: Uint8Array }[];
    file.close();
    assert.deepEqual(rows.map(({ about }) => (JSON.parse(about) as { id: string }).id), things.map(([id]) => id));
    assert.ok(rows.every(({ line }, at) => Buffer.from(line).toString() === things[at]![1]));
  });
}

/** So many things of an older archive, over a few weeks that take turns. */
const OLDER = Array.from({ length: 450 }, (_, n) => ({ ...thing(`line/${n}`), source: 'older', place: 'cabinet', moved: true, said: new Date(Date.parse('2026-06-01T08:00:00Z') - (n % 9) * 7 * 24 * 60 * 60_000).toISOString(), text: JSON.stringify({ kind: 'message', words: `The till ${n}. `.repeat(50) }) }));
for (const weeks of [1, 4, 9]) {
  test(`a writer that is killed in a large delivery, at its week ${weeks}, has each thing once when that comes again`, async () => {
    const on = archive();
    named(homeOf(on), 'kestrel', { Halden: { ...CARD.Halden, sources: [{ kind: 'older', on: 'this computer' }] } });
    mkdirSync(join(homeOf(on), CONFIG), { recursive: true });
    writeFileSync(join(homeOf(on), CONFIG, 'older-floor.txt'), '0\n');
    const ask = { do: 'take', computer: 'kestrel', things: OLDER };
    const first = start('writer', {}, on);
    first.say(take(1, 'one'));
    await answer(first);
    const records = join(on, 'areas', readdirSync(join(on, 'areas'))[0]!, 'older/records');
    mkdirSync(records, { recursive: true });
    const made = new Set<string>();
    const seen = Promise.withResolvers<void>();
    const watcher = watch(records, (_, name) => {
      if (/^[\d.-]+\.sqlite$/.test(name ?? '')) made.add(name!);
      if (made.size >= weeks) seen.resolve();
    });
    first.say({ n: 2, ask });
    await seen.promise;
    await first.kill();
    watcher.close();
    const again = start('writer', {}, on);
    again.say({ n: 3, ask });
    const { answer: all = [] } = (await answer(again))!;
    assert.deepEqual([all.length, new Set(all.map(({ said }) => said))], [450, new Set(['here'])]);
    await again.kill();
    const rows = readdirSync(records).filter((name) => name.endsWith('.sqlite')).flatMap((name) => {
      const file = new DatabaseSync(join(records, name), { readOnly: true });
      const its = file.prepare('select about from pieces').all() as { about: string }[];
      file.close();
      return its.map(({ about }) => (JSON.parse(about) as { id: string }).id);
    });
    assert.deepEqual(rows.toSorted(), OLDER.map(({ id }) => id).toSorted());
  });
}

test('somebody else who has the week to himself for a moment does not end the writer', async () => {
  const on = archive();
  const first = start('writer', {}, on);
  first.say(take(1, 'one'));
  await answer(first);
  await first.kill();
  // Made anew at each start, and so it shows when the next writer is up.
  rmSync(join(on, 'writer.sqlite'));
  const other = start('test/driver/busy.ts', {}, join(recordsOf(on), readdirSync(recordsOf(on)).find((name) => name.endsWith('.sqlite'))!));
  await other.next();
  const again = start('writer', {}, on);
  again.say(take(2, 'two'));
  assert.deepEqual(await answer(again), { n: 2, answer: HERE });
  for (const one of [other, again]) await one.kill();
});

test('the shipped reader answers for the area it was started for', async () => {
  const reader = start('reader', { env: { AREA: 'Halden' } });
  reader.say({ n: 1, ask: { area: 'Studio', question: { area: 'Studio' } } });
  const { n, answer } = JSON.parse(await reader.next() ?? '{}') as { n?: number; answer?: { area?: string; reason?: string } };
  assert.deepEqual([n, answer?.area, answer?.reason], [1, 'Halden', 'not-allowed']);
  await reader.kill();
});

test('the shipped writer copies the archive in steps, in a folder that somebody named too, and never makes that one', async () => {
  const on = archive();
  const elsewhere = join(on, 'elsewhere');
  const first = start('writer', {}, on);
  first.say(take(1, 'one'));
  await answer(first);
  const night = async (program: ReturnType<typeof start>) => {
    let said: unknown = 'more';
    while (said === 'more') {
      program.say({ n: 2, ask: { do: 'copy' } });
      said = (await answer(program))?.answer;
    }
    return said;
  };
  assert.equal(typeof await night(first), 'number');
  const copy = (place: string) => existsSync(place) ? readdirSync(place).filter((name) => name !== 'closed') : undefined;
  const [made = ''] = copy(join(on, 'copies'))!;
  assert.ok(['copy.json', 'state.sqlite', 'orders.sqlite', 'areas'].every((name) => existsSync(join(on, 'copies', made, name))));
  await first.kill();
  rmSync(join(on, 'state.sqlite'), { force: true });
  cpSync(join(on, 'copies', made, 'state.sqlite'), join(on, 'state.sqlite'));
  const config = join(homeOf(on), CONFIG);
  mkdirSync(config);
  writeFileSync(join(config, 'copies.txt'), `${elsewhere}\n`);
  const second = start('writer', {}, on);
  assert.deepEqual([typeof await night(second), copy(elsewhere)], ['number', undefined]);
  await second.kill();
});

test('the shipped writer without its state and its orders takes nothing, says what is broken, and has both back at the word of the person', async () => {
  const on = archive(true);
  const ORDER = { zone: 'UTC', proof: 'crate on the quay' };
  const asks = async (program: ReturnType<typeof start>, ask: object) => {
    program.say({ n: 1, ask });
    return (await answer(program))?.answer as unknown as { ordered?: string; at?: string; lines: string[] };
  };
  const orders = (program: ReturnType<typeof start>, order: object) => asks(program, { do: 'order', computer: 'kestrel', order: { ...ORDER, ...order } });
  const first = start('writer', {}, on);
  assert.equal((await orders(first, { order: 'choose' })).ordered, 'begun');
  await asks(first, take(1, 'one').ask);
  while (await asks(first, { do: 'copy' }) as unknown === 'more');
  await asks(first, take(1, 'two').ask);
  await first.kill();
  rmSync(join(on, 'orders.sqlite'));
  writeFileSync(join(on, 'state.sqlite'), 'x'.repeat(8192));

  const second = start('writer', {}, on);
  assert.deepEqual(await asks(second, take(1, 'three').ask), [{ said: 'later' }]);
  const { ordered, at, lines } = await orders(second, { order: 'open', proof: undefined });
  assert.deepEqual([ordered, existsSync(join(on, 'orders.sqlite'))], ['broken', false]);
  const copy = /restore "(.*)"$/.exec(lines.find((one) => one.includes('restore'))!)![1];
  assert.equal((await orders(second, { order: 'restore', copy, proof: 'crate' })).ordered, 'wrong');
  assert.equal((await orders(second, { order: 'restore', copy })).ordered, 'may go back');
  assert.equal((await orders(second, { order: 'restore', copy, at })).ordered, 'goes back');
  assert.equal(await asks(second, { do: 'copy' }), 'back');
  await second.kill();

  const third = start('writer', {}, on);
  assert.deepEqual([(await orders(third, { order: 'open' })).ordered, await asks(third, take(1, 'two').ask), await asks(third, take(1, 'three').ask)], ['state', HERE, HERE]);
  await third.kill();
  assert.deepEqual(held(on), ['one', 'two', 'three']);
});

test('the shipped writer closes its places and registers when the store is stopped, and marks them so', async () => {
  const on = archive();
  for (const end of ['SIGTERM', 'end of the pipe'] as const) {
    const program = spawn(process.execPath, ['src/store/programs/writer.ts', homeOf(on)], { env: { ...process.env, HOME: homeOf(on) }, stdio: ['pipe', 'pipe', 'ignore'] });
    running.push({ kill: async () => { program.kill('SIGKILL'); } });
    const gone = once(program, 'close');
    const lines = createInterface({ input: program.stdout! });
    const taken = new Promise<void>((done) => { lines.on('line', (line) => { if ((JSON.parse(line) as { n?: number }).n === 1) done(); }); });
    program.stdin!.write(`${JSON.stringify(take(1, end))}\n`);
    await taken;
    if (end === 'SIGTERM') program.kill(end);
    else program.stdin!.end();
    assert.deepEqual(await gone, [0, null], end);
    const area = join(on, 'areas', readdirSync(join(on, 'areas'))[0]!);
    assert.deepEqual([existsSync(join(on, 'places.sqlite.sound')), existsSync(join(area, 'register.sqlite.sound'))], [true, true], end);
  }
});
