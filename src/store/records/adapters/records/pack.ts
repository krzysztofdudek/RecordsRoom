import { existsSync } from 'node:fs';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { openToWrite } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import type { Numbered } from '../../domain/piece.ts';
import { forget, giveName, make, opened, pieceFrom, reading, type File, type Row } from './file.ts';

/** So many bytes of lines are pressed together, and the packer looks back over all of them: 2 to the 24th. */
const BLOCK = 16 * 1024 * 1024;
const HOW = { params: { [constants.ZSTD_c_windowLog]: 24, [constants.ZSTD_c_enableLongDistanceMatching]: 1, [constants.ZSTD_c_checksumFlag]: 1 } };

function unpressed(bytes: Uint8Array) {
  try {
    return zstdDecompressSync(bytes);
  } catch {
    throw fault('a damaged file of the records');
  }
}

/** The pieces of one file that fit, in the order of their numbers, each with its line held against its seal. */
export function* piecesIn(file: File, after = 0): Generator<[Numbered, Row]> {
  let block = { number: -1, bytes: Buffer.alloc(0) };
  for (const row of file.prepare('select * from pieces where number > ? order by number').iterate(after) as unknown as Iterable<Row>) {
    if (row.block !== null && row.block !== block.number) {
      const found = file.prepare('select bytes from blocks where number = ?').get(row.block) as { bytes: Uint8Array } | undefined;
      if (!found) throw fault('a damaged file of the records');
      block = { number: row.block, bytes: unpressed(found.bytes) };
    }
    yield [pieceFrom(row, row.block === null ? row.line : block.bytes.subarray(row.at!, row.at! + row.size)), row];
  }
}

function fill(old: File, fresh: File) {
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
    const line = Buffer.from(piece.text);
    if (size + line.length > BLOCK) press();
    put.run(row.number, row.seal, row.about, row.came, row.size, block, size);
    held.push(line);
    size += line.length;
  }
  press();
  fresh.exec('commit');
}

/** Every piece of the old one is in the new one, read back from its file. */
function compare(old: File, path: string) {
  reading(path, (fresh) => {
    const read = piecesIn(fresh);
    for (const [piece] of piecesIn(old)) {
      const other = read.next().value?.[0];
      if (!other || other.number !== piece.number || other.text !== piece.text) throw fault('a damaged file of the records');
    }
    if (!read.next().done) throw fault('a damaged file of the records');
  });
}

/** Writes the packed file beside the old one and gives it the old name. Killed anywhere, one whole file stands. False when somebody reads the old one: another time. */
export function pack(path: string) {
  const beside = `${path}.packed`;
  const old = opened(path);
  try {
    make(beside, (fresh) => fill(old, fresh));
    compare(old, beside);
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
