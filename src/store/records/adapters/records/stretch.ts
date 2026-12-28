import { isShut } from '../../../../both/database.ts';
import type { Read } from '../../domain/piece.ts';
import { isDamaged, isWhole, pieceFrom, reading, type File } from './file.ts';
import { linesIn } from './pack.ts';

/** So many pieces at most behind this number, and no more once their texts have `room` bytes. */
export function stretchIn(file: File, number: number, most: number, room: number) {
  const found: Read = { pieces: [], unread: [] };
  let size = 0;
  for (const [row, line] of linesIn(file, number)) {
    if (isWhole(row, line)) found.pieces.push(pieceFrom(row, line));
    else found.unread.push(row.number);
    size += row.size;
    if (found.pieces.length + found.unread.length >= most || size >= room) break;
  }
  return found;
}

/** For whoever reads beside the writer. The file is open for this stretch alone, so the writer finds a moment to pack it. */
export function stretchFrom(path: string, number: number, most: number, room: number): Read | 'damaged' {
  try {
    return reading(path, (file) => stretchIn(file, number, most, room));
  } catch (error) {
    if (!isDamaged(error) && !isShut(path, error)) throw error;
    return 'damaged';
  }
}
