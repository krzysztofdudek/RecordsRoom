import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statfsSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { hasChosen } from '../driver/person.ts';
import { started } from '../driver/program.ts';

const MEGABYTE = 1024 * 1024;
const disk = process.env.SMALL_DISK;

/** This file once more, for whom a disk of 96 MB lies in this folder. Nobody else sees it, and it goes with that program. */
function onSmallDisk(folder: string) {
  const inside = ['sh', '-c', 'mount -t tmpfs -o size=96m none "$1" && exec env -u NODE_TEST_CONTEXT SMALL_DISK="$1" "$2" "$3"', 'sh', folder, process.execPath, import.meta.filename];
  // Some systems let only an administrator do that, and a computer that runs tests often gives them the right.
  for (const [program = '', ...given] of [['unshare', '--map-root-user', '--mount'], ['sudo', '--non-interactive', 'unshare', '--mount']]) {
    if (spawnSync(program, [...given, 'mount', '-t', 'tmpfs', 'none', folder]).status === 0) return spawnSync(program, [...given, ...inside], { encoding: 'utf8', timeout: 30_000 });
  }
  return undefined;
}

if (disk === undefined) test('on a disk that fills up the living archive goes on, and the last copy stands', { skip: process.platform !== 'linux' && 'only Linux lends a small disk' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'small-'));
  try {
    const ran = onSmallDisk(folder);
    assert.ok(ran, 'this computer lends no small disk');
    assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
else test('inside', async (t) => {
  const open = (...given: Parameters<typeof started>) => {
    const program = started(...given);
    t.after(program.kill);
    return program;
  };
  const copies = join(disk, 'copies');
  const free = () => { const { bavail, bsize } = statfsSync(disk); return bavail * bsize / MEGABYTE; };
  const fill = (path: string, leave: number) => {
    const file = openSync(path, 'w');
    try {
      while (free() > leave) writeSync(file, Buffer.alloc(Math.max(4096, Math.min(MEGABYTE, Math.floor((free() - leave) * MEGABYTE)))));
    } catch (error) {
      // Not a byte is left, as it is wanted.
      assert.equal((error as { code?: string }).code, 'ENOSPC');
    } finally {
      closeSync(file);
    }
  };
  const tried = () => {
    const state = new DatabaseSync(join(disk, 'state.sqlite'), { readOnly: true });
    try {
      return (JSON.parse((state.prepare("select said from nights where what = 'tried'").get() as { said: string }).said) as { how: string }).how;
    } finally {
      state.close();
    }
  };
  /** The one copy, once each of its files was read again. */
  const standing = () => {
    const names = readdirSync(copies).filter((name) => name !== 'closed');
    assert.equal(names.length, 1, names.join(' '));
    const { night } = JSON.parse(readFileSync(join(copies, names[0]!, 'copy.json'), 'utf8')) as { night: { at: string; files: { path: string; sum: string }[] } };
    for (const { path, sum } of night.files) assert.equal(createHash('sha256').update(readFileSync(join(copies, names[0]!, path))).digest('hex'), sum, path);
    return night.at;
  };
  const taking = (id: string, megabytes: number) => ({ do: 'take', computer: 'kestrel', things: [{ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', text: randomBytes(megabytes * MEGABYTE / 2).toString('hex') }] });
  /** The writer with a time of ours. With a floor it measures what is free, and without one somebody else takes the room meanwhile. */
  const writerAt = (floor?: number) => {
    const program = open('test/sizes/writer-at.ts', disk, { env: { NODE_NO_WARNINGS: '1' }, more: floor === undefined ? [] : ['', `${floor}`] });
    return {
      kill: program.kill,
      asks: async (at: string, line: object) => {
        program.say({ at, line });
        return program.next();
      },
      copies: async (at: string) => {
        let steps = 0;
        for (let said: string | undefined = 'more'; said === 'more'; steps++) {
          program.say({ at, line: { do: 'copy' } });
          said = await program.next();
          assert.ok(said, 'the writer ended');
        }
        return steps;
      },
    };
  };
  const shipped = async (...lines: object[]) => {
    const program = open('src/store/programs/writer.ts', disk);
    const answers: unknown[] = [];
    for (const [n, ask] of [{ do: 'look' }, ...lines].entries()) {
      program.say({ n, ask });
      let said: { n?: number; answer?: unknown } | undefined;
      do {
        const text = await program.next();
        assert.ok(text, 'the writer ended');
        said = JSON.parse(text) as typeof said;
      } while (said?.n !== n);
      answers.push(said.answer);
    }
    await program.kill();
    return answers;
  };

  mkdirSync(join(disk, '.config/areas'), { recursive: true });
  writeFileSync(join(disk, '.config/areas/This computer.txt'), 'kestrel\n');
  writeFileSync(join(disk, '.config/areas/Halden.json'), JSON.stringify({ area: 1, name: 'Halden', agents_on: ['kestrel'] }));
  hasChosen(disk);
  await shipped();
  const first = writerAt();
  assert.equal(await first.asks('2026-12-15T08:30:00.000Z', taking('one', 4)), 'here');
  await first.copies('2026-12-15T09:30:00.000Z');
  const FIRST = standing();
  assert.equal(await first.asks('2026-12-15T10:00:00.000Z', taking('two', 14)), 'here');
  await first.kill();

  // There is not enough room beside what has to stay free, and nothing is begun.
  const measured = writerAt(MEGABYTE);
  await measured.asks('2026-12-16T01:00:00.000Z', { do: 'look' });
  fill(join(disk, 'of somebody else'), 12);
  const before = free();
  assert.deepEqual([await measured.copies('2026-12-16T04:00:00.000Z'), tried(), standing()], [1, 'full', FIRST]);
  assert.ok(free() > before - 1, `${free()} of ${before} MB`);
  await measured.kill();

  // The room ends in the middle.
  const surprised = writerAt();
  assert.ok(await surprised.copies('2026-12-16T05:30:00.000Z') > 1);
  assert.deepEqual([tried(), standing()], ['full', FIRST]);
  assert.ok(free() > before - 1, `${free()} of ${before} MB`);
  assert.equal(await surprised.asks('2026-12-16T06:00:00.000Z', taking('three', 1)), 'here');
  await surprised.kill();

  // A writer was killed over it, and its half holds the last byte.
  mkdirSync(join(copies, 'new'));
  writeFileSync(join(copies, 'closed', 'f'.repeat(64)), Buffer.alloc(MEGABYTE));
  fill(join(copies, 'new/state.sqlite'), 0);
  assert.ok(free() < 0.01 && statSync(join(copies, 'new/state.sqlite')).size > 0);
  const [, answer] = await shipped(taking('four', 1));
  assert.deepEqual([answer, standing(), readdirSync(join(copies, 'closed'))], [[{ said: 'here', area: 'Halden' }], FIRST, []]);
});
