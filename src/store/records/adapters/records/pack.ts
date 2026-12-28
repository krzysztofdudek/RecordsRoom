import { existsSync } from 'node:fs';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { openToWrite } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import type { Numbered } from '../../domain/piece.ts';
import { forget, giveName, make, opened, pieceFrom, reading, type File, type Row } from './file.ts';

/** So many bytes of lines are pressed together, and the packer looks back over all of them: 2 to the 24th. */
const BLOCK = 16 * 1024 * 1024;
const HOW = { params: { [constants.ZSTD_c_windowLog]: 24, [constants.ZSTD_c_enableLongDistanceMatching]: 1, [constants.ZSTD_c_checksumFlag]: 1 } };

function unpressed(bytes: unknown) {
  if (!(bytes instanceof Uint8Array)) return undefined;
  try {
    return zstdDecompressSync(bytes);
  } catch (error) {
    if (!(error as { code?: string }).code?.startsWith('ZSTD_')) throw error;
    return undefined;
  }
}

/** The rows of these numbers, each with its line as above. */
export function* linesAt(file: File, numbers: number[]): Generator<[Row, Uint8Array | null]> {
  for (const number of numbers.toSorted((a, b) => a - b)) {
    const next = linesIn(file, number - 1).next().value;
    if (next?.[0].number === number) yield next;
  }
}

/** The rows of one file in the order of their numbers, each with its line, or with null when its block cannot be read. */
export function* linesIn(file: File, after = 0): Generator<[Row, Uint8Array | null]> {
  let block: { number: number; bytes?: Buffer } = { number: -1 };
  for (const row of file.prepare('select * from pieces where number > ? order by number').iterate(after) as unknown as Iterable<Row>) {
    if (row.block !== null && row.block !== block.number) {
      const found = file.prepare('select bytes from blocks where number = ?').get(row.block) as { bytes: Uint8Array } | undefined;
      block = { number: row.block, bytes: unpressed(found?.bytes) };
    }
    yield [row, row.block === null ? row.line : block.bytes?.subarray(row.at!, row.at! + row.size) ?? null];
  }
}

/** All pieces of one file, each line held against its seal. */
export function* piecesIn(file: File): Generator<[Numbered, Row]> {
  for (const [row, line] of linesIn(file)) yield [pieceFrom(row, line), row];
}

function fill(old: File, fresh: File, without: ReadonlySet<number>) {
  const put = fresh.prepare('insert into pieces values (?, ?, ?, ?, ?, null, ?, ?)');
  let held: Buffer[] = [];
  let size = 0;
  let block = 1;
  const press = () => {
    if (!held.length) return;
    fresh.prepare('insert into blocks values (?, ?)').run(block, zstdCompressSync(Buffer.concat(held), HOW));
    block += 1;
    held = [];
    size = 0;
  };
  fresh.exec('begin');
  for (const [piece, row] of piecesIn(old)) {
    if (without.has(piece.number)) continue;
    const line = Buffer.from(piece.text);
    if (size + line.length > BLOCK) press();
    put.run(row.number, row.seal, row.about, row.came, row.size, block, size);
    held.push(line);
    size += line.length;
  }
  press();
  fresh.exec('commit');
}

/** Every piece of the old one that stays is in the new one, read back from its file. */
function compare(old: File, path: string, without: ReadonlySet<number>) {
  reading(path, (fresh) => {
    const read = piecesIn(fresh);
    for (const [piece] of piecesIn(old)) {
      if (without.has(piece.number)) continue;
      const other = read.next().value?.[0];
      if (!other || other.number !== piece.number || other.text !== piece.text) throw fault('a damaged file of the records');
    }
    if (!read.next().done) throw fault('a damaged file of the records');
  });
}

/** Writes the packed file, `without` some numbers, beside the old one and gives it the old name. Killed anywhere, one whole file stands. False when somebody reads the old one: another time. */
export function pack(path: string, without: ReadonlySet<number> = new Set()) {
  const beside = `${path}.packed`;
  const old = opened(path);
  try {
    make(beside, (fresh) => fill(old, fresh, without));
    compare(old, beside, without);
  } catch (error) {
    for (const name of [beside, `${beside}.new`]) forget(name);
    throw error;
  } finally {
    old.close();
  }
  // A journal of the old file that stayed would be laid over the new one.
  openToWrite(path).close();
  if (existsSync(`${path}-wal`)) {
    forget(beside);
    return false;
  }
  giveName(beside, path);
  return true;
}
