import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { filesOn } from '../../../../sim/ports/store/records/files.ts';
import { readingAnewOn } from '../../../../sim/ports/store/records/reading-anew.ts';
import { emptyDisk, recordsOn } from '../../../../sim/ports/store/records/records.ts';
import { attachmentsIn } from '../../../../src/store/records/adapters/files/folder.ts';
import { readingAnewIn } from '../../../../src/store/records/adapters/reading-anew/files.ts';
import { stretchFrom } from '../../../../src/store/records/adapters/records/stretch.ts';
import { recordsIn } from '../../../../src/store/records/adapters/records/weeks.ts';
import { apartOf, olderOf } from '../../../../src/store/records/domain/apart.ts';
import type { Files, Numbered, Piece, ReadingAnew, Records } from '../../../../src/store/records/offers.ts';

const [A1, A2, A3] = ['a1a1a1a1a1a1', 'a2a2a2a2a2a2', 'a3a3a3a3a3a3'];
const FILE = '2026-12-14.1';
const LATER = '2026-12-23T09:00:00.000Z';
const piece = (id: string, more: Partial<Piece> = {}): Piece => ({ source: 'older', place: 'cabinet', id, version: '1', computer: 'kestrel', said: '2026-12-15T08:30:00.000Z', came: '2026-12-15T08:30:00.000Z', text: `After the audit, ${id}.`, sum: `sum of ${id}`, ...more });
type Side = { records: Records; close(): void; files: Files; reading: ReadingAnew; spoil(how: 'a line' | 'whole'): void };

function contract(side: string, make: () => Side) {
  const allIn = async (reading: ReadingAnew, area: string, isApart = false) => {
    const found: Numbered[] = [];
    const unread: number[] = [];
    for (const file of await reading.files(area, isApart)) {
      for (let at = 0; ;) {
        const read = await reading.after(area, isApart, file, at);
        assert.ok(read !== 'damaged');
        if (!read.pieces.length && !read.unread.length) break;
        found.push(...read.pieces);
        unread.push(...read.unread);
        at = Math.max(read.pieces.at(-1)?.number ?? 0, read.unread.at(-1) ?? 0);
      }
    }
    return { ids: found.map(({ id }) => id), found, unread };
  };

  test(`${side} reading-anew: it gives what an older archive handed over, as it came, and says apart what is kept apart`, async () => {
    const { records, reading } = make();
    assert.deepEqual([await reading.areas(), await reading.files(A1, false)], [[], []]);
    const one = piece('one', { names: ['old/1'], files: [{ of: 'words', sum: 'ab', size: 2 }], text: 'caf\u00e9 \u2028' });
    await records.add(olderOf(A2), piece('two'));
    await records.add(olderOf(A1), one);
    await records.add(olderOf(A1), piece('earlier', { said: '2026-11-02T10:00:00.000Z' }));
    await records.add(apartOf(olderOf(A1)), piece('apart'));
    await records.add(A3, piece('of its own', { source: 'claude-code' }));
    await records.add(A1, piece('beside it', { source: 'claude-code' }));
    await records.settle();
    assert.deepEqual([await reading.areas(), await reading.files(A1, false), await reading.files(A1, true), await reading.files(A2, true)], [[A1, A2], ['2026-11-02.1', FILE], [FILE], []]);
    const { found } = await allIn(reading, A1);
    assert.deepEqual(found.map(({ number, ...its }) => its), [piece('earlier', { said: '2026-11-02T10:00:00.000Z' }), one]);
    assert.deepEqual([(await allIn(reading, A1, true)).ids, (await allIn(reading, A2)).ids, await reading.after(A1, false, '2026-12-21.1', 0)], [['apart'], ['two'], { pieces: [], unread: [] }]);
  });

  test(`${side} reading-anew: the writer adds and packs beside it, and nothing is read twice or left out`, async () => {
    const { records, reading } = make();
    const ids = Array.from({ length: 20 }, (_, n) => `thing ${n}`);
    for (const id of ids.slice(0, 10)) await records.add(olderOf(A1), piece(id));
    await records.settle();
    const first = await reading.after(A1, false, FILE, 0);
    assert.ok(first !== 'damaged');
    for (const id of ids.slice(10)) await records.add(olderOf(A1), piece(id));
    await records.settle();
    while (await records.tidy(LATER));
    assert.deepEqual((await allIn(reading, A1)).ids, ids);
    const behind: string[] = [];
    for (let at = first.pieces.at(-1)!.number; ;) {
      const read = await reading.after(A1, false, FILE, at);
      assert.ok(read !== 'damaged');
      if (!read.pieces.length) break;
      behind.push(...read.pieces.map(({ id }) => id));
      at = read.pieces.at(-1)!.number;
    }
    assert.deepEqual([...first.pieces.map(({ id }) => id), ...behind], ids);
  });

  test(`${side} reading-anew: a line that is no longer what was written is named by its number, and a damaged file as such`, async () => {
    const { records, close, reading, spoil } = make();
    await records.add(olderOf(A1), piece('one'));
    const { number } = await records.add(olderOf(A1), piece('two', { text: 'x'.repeat(40) })) as { number: number };
    await records.settle();
    close();
    spoil('a line');
    const { ids, unread } = await allIn(reading, A1);
    assert.deepEqual([ids, unread], [['one'], [number]]);
    spoil('whole');
    assert.equal(await reading.after(A1, false, FILE, 0), 'damaged');
  });

  test(`${side} reading-anew: a file is counted and summed up from its bytes, or read as words, and one that is not there or not whole has none`, async () => {
    const { files, reading } = make();
    const bytes = Buffer.alloc(3 * 1024 * 1024 + 5, 'ledger ');
    const sum = createHash('sha256').update(bytes).digest('hex');
    await files.put(olderOf(A1), { sum, size: bytes.length, from: 0, bytes: bytes.subarray(0, 100) });
    assert.equal(await reading.attached(A1, false, sum), undefined);
    await files.put(olderOf(A1), { sum, size: bytes.length, from: 100, bytes: bytes.subarray(100) });
    assert.deepEqual([await reading.attached(A1, false, sum), await reading.attached(A1, true, sum), await reading.attached(A2, false, sum)], [{ size: bytes.length, sum: `sha256:${sum}` }, undefined, undefined]);
    const text = 'the caf\u00e9 by the lock';
    const its = createHash('sha256').update(text).digest('hex');
    await files.put(apartOf(olderOf(A1)), { sum: its, size: Buffer.byteLength(text), from: 0, bytes: Buffer.from(text) });
    assert.deepEqual([await reading.words(A1, true, its), await reading.words(A1, false, its), await reading.words(A2, true, its)], [text, undefined, undefined]);
  });
}

contract('simulated', () => {
  const disk = emptyDisk();
  return { records: recordsOn(disk), close: () => {}, files: filesOn(disk), reading: readingAnewOn(disk), spoil: (how) => { disk.areas.get(olderOf(A1))!.at(-1)!.damaged = how; } };
});

const scratch = mkdtempSync(join(tmpdir(), 'reading-anew-'));
const opened = new Set<{ close(): void }>();
after(() => {
  for (const records of opened) records.close();
  rmSync(scratch, { recursive: true, force: true });
});
contract('real', () => {
  const folder = mkdtempSync(join(scratch, 'archive-'));
  const records = recordsIn(folder);
  opened.add(records);
  const path = join(folder, 'areas', olderOf(A1), `records/${FILE}.sqlite`);
  return {
    records, close: () => { opened.delete(records); records.close(); }, files: attachmentsIn(folder), reading: readingAnewIn(folder, stretchFrom),
    spoil: (how) => {
      if (how === 'whole') return writeFileSync(path, 'no database, but long enough to be read as the head of one.'.repeat(4));
      const bytes = readFileSync(path);
      bytes[bytes.indexOf('xxxxxxxxxx') + 5] = 121;
      writeFileSync(path, bytes);
    },
  };
});
