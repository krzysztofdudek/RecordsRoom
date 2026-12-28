import { isShut } from '../../../../both/database.ts';
import type { Reading } from '../../ports/reading.ts';
import { highestIn, isDamaged, isWhole, pieceFrom, reading } from './file.ts';
import { linesAt } from './pack.ts';

/** The pieces of these numbers in one file. */
export function pickedFrom(path: string, numbers: number[]): Awaited<ReturnType<Reading['pieces']>> {
  try {
    return reading(path, (file) => [...linesAt(file, numbers)].map(([row, line]) => isWhole(row, line) ? pieceFrom(row, line) : { number: row.number, damaged: true }));
  } catch (error) {
    if (!isDamaged(error)) throw error;
    // The whole file, and whoever asked says so.
    return numbers.map((number) => ({ number, damaged: true }));
  }
}

/** By the same look with which a writer tells at its start. */
export function isSound(path: string) {
  try {
    reading(path, highestIn);
    return true;
  } catch (error) {
    if (!isDamaged(error) && !isShut(path, error)) throw error;
    return false;
  }
}
