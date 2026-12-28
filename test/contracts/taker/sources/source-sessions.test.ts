import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, closeSync, fstatSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { newProgram, sessionsOf, writes } from '../../../../sim/ports/taker/sources/source-sessions.ts';
import { sessionsIn } from '../../../../src/taker/sources/adapters/source-sessions/folder.ts';
import type { SourceSessions } from '../../../../src/taker/sources/ports/source-sessions.ts';

const ONE = 'returns/one.jsonl';
/** What the program, or the person, does to its folder. A way ends with `/` when it is a folder's. */
type Side = { sessions: SourceSessions; writes(way: string, text: string): void; grows(way: string, text: string): void; removes(way: string): void; names(way: string, again: string): void; links(way: string, to: string): void; shuts(way: string): void };
const text = (got: Uint8Array | 'gone') => typeof got === 'string' ? got : Buffer.from(got).toString();
const places = async ({ files }: SourceSessions) => (await files()).files.map(({ conversation, place, size }) => [conversation, place, size]);

function contract(side: string, make: () => Side) {
  test(`${side} source-sessions: a program that has written nothing yet has no conversations`, async () => {
    const { sessions } = make();
    assert.deepEqual([await sessions.files(), await sessions.keeps()], [{ files: [], shut: [], missing: true }, 30]);
  });
  test(`${side} source-sessions: each conversation comes before the agents that it sent out, whatever the project is called`, async () => {
    const { sessions, ...does } = make();
    does.writes('returns/one/subagents/agent-2.jsonl', 'abcd');
    does.writes('-ada-returns, again/two.jsonl', 'abc');
    does.writes(ONE, 'ab');
    does.writes('returns/empty.jsonl', '');
    does.writes('returns/one/notes.txt', 'abc');
    assert.deepEqual(await places(sessions), [['two', 'two', 3], ['one', 'one', 2], ['one', 'one/subagents/agent-2', 4]].toSorted((a, b) => String(a[1]).length - String(b[1]).length || (a[1]! === 'two' ? -1 : 1)));
  });
  test(`${side} source-sessions: any part of a file is read, and fewer bytes only at its end`, async () => {
    const { sessions, ...does } = make();
    does.writes(ONE, 'abcdef');
    const { path } = (await sessions.files()).files[0]!;
    assert.deepEqual([text(await sessions.read(path, 0, 100)), text(await sessions.read(path, 2, 3)), text(await sessions.read(path, 6, 3)), text(await sessions.read(path, 9, 3))], ['abcdef', 'cde', '', '']);
  });
  test(`${side} source-sessions: a file has another stamp when it grew, when it was written anew with the same length, and else the same`, async () => {
    const { sessions, ...does } = make();
    const stamp = async () => (await sessions.files()).files[0]!.stamp;
    does.writes(ONE, 'abc');
    const stamps = [await stamp(), await stamp()];
    does.grows(ONE, 'def');
    stamps.push(await stamp());
    does.writes(ONE, 'ghijkl');
    stamps.push(await stamp());
    assert.deepEqual([stamps[0] === stamps[1], new Set(stamps).size], [true, 3]);
  });
  test(`${side} source-sessions: a file that was cut or deleted since it was listed gives what is there, or is gone`, async () => {
    const { sessions, ...does } = make();
    does.writes(ONE, 'abcdef');
    const { path } = (await sessions.files()).files[0]!;
    does.writes(ONE, 'xy');
    const cut = text(await sessions.read(path, 0, 6));
    does.removes(ONE);
    assert.deepEqual([cut, await sessions.read(path, 0, 6), await sessions.files()], ['xy', 'gone', { files: [], shut: [], missing: false }]);
  });
  test(`${side} source-sessions: the same file under two names is two conversations, and behind a link it is one`, async () => {
    const { sessions, ...does } = make();
    does.writes(ONE, 'abc');
    does.names(ONE, 'returns/two.jsonl');
    does.links('returns/three.jsonl', ONE);
    assert.deepEqual((await places(sessions)).map(([id]) => id), ['one', 'two']);
  });
  test(`${side} source-sessions: what may not be opened is counted, and hides nothing else`, async () => {
    const { sessions, ...does } = make();
    does.writes(ONE, 'abc');
    does.writes('garden/two.jsonl', 'abc');
    does.writes('returns/three.jsonl', 'abc');
    does.shuts('garden/');
    does.shuts(ONE);
    const { files, shut } = await sessions.files();
    assert.deepEqual([shut.map((one) => one.endsWith('garden')), await Promise.all(files.map(async ({ place, path }) => [place, text(await sessions.read(path, 0, 9))]))], [[true], [['one', 'gone'], ['three', 'abc']]]);
  });
}
contract('simulated', () => {
  const program = newProgram();
  const now = '2026-12-15T08:30:00.000Z';
  return {
    sessions: sessionsOf(program),
    writes: (way, said) => writes(program, way, Buffer.from(said), now),
    grows: (way, said) => writes(program, way, Buffer.from(said), now, true),
    removes: (way) => { program.files.delete(way); },
    names: (way, again) => { program.files.set(again, program.files.get(way)!); },
    links: (way, to) => { program.links.set(way, to); },
    shuts: (way) => { program.shut.add(way); },
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'sessions-'));
const shut = new Set<string>();
const opens = () => {
  for (const one of shut) chmodSync(one, 0o700);
  shut.clear();
};
after(() => {
  opens();
  rmSync(scratch, { recursive: true, force: true });
});
/** `folder` is made with the first file. A disk may count its time in steps that are longer than a test, so each write gets a time of its own. */
const real = () => {
  const home = mkdtempSync(join(scratch, 'home-'));
  const folder = join(home, 'projects');
  let time = 1_800_000_000;
  const at = (way: string) => {
    mkdirSync(dirname(join(folder, way)), { recursive: true });
    return join(folder, way);
  };
  const then = (way: string) => utimesSync(join(folder, way), time += 1, time);
  return {
    home,
    folder,
    sessions: sessionsIn(folder, join(home, 'settings.json')),
    writes: (way: string, said: string) => { writeFileSync(at(way), said); then(way); },
    grows: (way: string, said: string) => { appendFileSync(at(way), said); then(way); },
    removes: (way: string) => rmSync(join(folder, way)),
    names: (way: string, again: string) => linkSync(join(folder, way), at(again)),
    links: (way: string, to: string) => symlinkSync(join(folder, to), at(way)),
    shuts: (way: string) => {
      const path = join(folder, way);
      chmodSync(path, 0);
      shut.add(path);
    },
  };
};
contract('real', real);

test('real source-sessions: a stamp changes with the size alone and with the time alone', async () => {
  const { folder, sessions, ...does } = real();
  does.writes(ONE, 'abc');
  const path = join(folder, ONE);
  const stamp = async () => (await sessions.files()).files[0]!.stamp;
  const first = await stamp();
  utimesSync(path, 1_700_000_000, 1_700_000_000);
  const back = await stamp();
  appendFileSync(path, 'd');
  utimesSync(path, 1_700_000_000, 1_700_000_000);
  const longer = await stamp();
  writeFileSync(`${path}.new`, 'abcd');
  utimesSync(`${path}.new`, 1_700_000_000, 1_700_000_000);
  renameSync(`${path}.new`, path);
  assert.equal(new Set([first, back, longer, await stamp()]).size, 4);
});
test('real source-sessions: a folder behind a link is looked through once, and links in a circle or to nowhere end', async () => {
  const { home, folder, sessions, ...does } = real();
  does.writes(ONE, 'abc');
  mkdirSync(join(home, 'elsewhere/returns'), { recursive: true });
  writeFileSync(join(home, 'elsewhere/returns/two.jsonl'), 'abcd');
  symlinkSync(join(home, 'elsewhere/returns'), join(folder, 'linked'));
  symlinkSync(join(home, 'elsewhere/returns'), join(folder, 'linked again'));
  symlinkSync(folder, join(folder, 'returns/up'));
  symlinkSync('round.jsonl', join(folder, 'returns/round.jsonl'));
  symlinkSync('nowhere', join(folder, 'returns/nowhere.jsonl'));
  assert.deepEqual([await places(sessions), (await sessions.files()).shut.length], [[['one', 'one', 3], ['two', 'two', 4]].toSorted((a, b) => (a[0] === 'two' ? -1 : 1) - (b[0] === 'two' ? -1 : 1)), 0]);
});
test('real source-sessions: the folder itself may be a link', async () => {
  const { home, sessions } = real();
  mkdirSync(join(home, 'big disk/returns'), { recursive: true });
  writeFileSync(join(home, 'big disk/returns/one.jsonl'), 'abc');
  symlinkSync(join(home, 'big disk'), join(home, 'projects'));
  assert.deepEqual(await places(sessions), [['one', 'one', 3]]);
});
test('real source-sessions: a folder that is a file, or a link to a disk that is away, is missing', async () => {
  const [plain, linked] = [real(), real()];
  writeFileSync(plain.folder, 'abc');
  symlinkSync('big disk', linked.folder);
  for (const { sessions } of [plain, linked]) assert.deepEqual(await sessions.files(), { files: [], shut: [], missing: true });
});
test('real source-sessions: a name of any signs leads back to its file', async (t) => {
  const { folder, sessions, ...does } = real();
  const names = ['a b', '-', "it's", 'quo"te', 'new\nline', '\u00e9t\u00e9', 'e\u0301te\u0301', '\u6771', '\u{1f4e6}', '%2e%2e', '$(ls)', '*'];
  for (const name of names) does.writes(`${name}/${name}.jsonl`, name);
  // No text, but a name on Linux. A disk of macOS refuses it.
  const odd = Buffer.concat([Buffer.from(`${folder}/`), Buffer.from([0xff, 0xfe]), Buffer.from('.jsonl')]);
  try {
    writeFileSync(odd, 'odd');
    names.push('odd');
  } catch (error) {
    t.diagnostic(`${(error as NodeJS.ErrnoException).code}`);
  }
  const { files } = await sessions.files();
  const read: string[] = [];
  for (const { path } of files) read.push(text(await sessions.read(path, 0, 99)).normalize());
  // A disk may take the two spellings of one word for the same name.
  assert.deepEqual(new Set(read), new Set(names.map((name) => name.normalize())));
});
test('real source-sessions: thousands of files are listed', async () => {
  const { folder, sessions } = real();
  for (let n = 0; n < 50; n++) mkdirSync(join(folder, `project ${n}`), { recursive: true });
  for (let n = 0; n < 5000; n++) writeFileSync(join(folder, `project ${n % 50}/${n}.jsonl`), 'x');
  const { files } = await sessions.files();
  assert.deepEqual([files.length, new Set(files.map(({ path }) => path)).size], [5000, 5000]);
});
test('real source-sessions: nothing of it is held open, locked, written or made, and the program may do with it what it likes', async () => {
  const { home, folder, sessions, ...does } = real();
  does.writes(ONE, 'abc');
  const path = join(folder, ONE);
  const before = statSync(path);
  const theirs = [home, folder, dirname(path), path].map((one) => statSync(one).ino);
  const mine = openSync(path, 'a');
  const { files } = await sessions.files();
  assert.equal(text(await sessions.read(files[0]!.path, 0, 9)), 'abc');
  await sessions.keeps();
  // Not how many are open, for other tests of this process open and close files of their own meanwhile.
  const held = readdirSync('/dev/fd').map(Number).filter((one) => {
    try {
      return theirs.includes(fstatSync(one).ino);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EBADF') throw error;
      return false;
    }
  });
  assert.deepEqual(held, [mine]);
  const { mtimeMs, ctimeMs, size } = statSync(path);
  assert.deepEqual([mtimeMs, ctimeMs, size, readdirSync(home), readdirSync(dirname(path))], [before.mtimeMs, before.ctimeMs, before.size, ['projects'], ['one.jsonl']]);
  appendFileSync(mine, 'def');
  closeSync(mine);
  truncateSync(path, 2);
  renameSync(path, `${path}.old`);
  assert.equal(await sessions.read(files[0]!.path, 0, 9), 'gone');
});
test('real source-sessions: a file that shrinks while it is read gives the bytes that are there', async () => {
  const { folder, sessions, ...does } = real();
  does.writes(ONE, 'x'.repeat(8_000_000));
  const { path } = (await sessions.files()).files[0]!;
  const reading = sessions.read(path, 0, 8_000_000);
  truncateSync(join(folder, ONE), 10);
  const got = text(await reading);
  assert.ok(got === 'x'.repeat(got.length) && got.length >= 10);
});
test('real source-sessions: what is no plain file is not opened', async () => {
  const { folder, sessions, ...does } = real();
  does.writes(ONE, 'abc');
  mkdirSync(join(folder, 'returns/two.jsonl'));
  // To open a pipe would hold the reading for ever.
  execFileSync('mkfifo', [join(folder, 'returns/three.jsonl')]);
  assert.deepEqual(await places(sessions), [['one', 'one', 3]]);
});
test('real source-sessions: how long the program keeps a conversation stands in its settings, and else it is thirty days', async () => {
  const { home, sessions } = real();
  const said: number[] = [];
  for (const settings of ['{ "cleanupPeriodDays": 7 }', '{ "cleanupPeriodDays": "7" }', '{ "cleanupPeriodDays": 0 }', '{', '[]']) {
    writeFileSync(join(home, 'settings.json'), settings);
    said.push(await sessions.keeps());
  }
  assert.deepEqual(said, [7, 30, 30, 30, 30]);
});
