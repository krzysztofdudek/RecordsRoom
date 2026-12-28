import { countsOf } from '../../domain/count.ts';
import { isShut } from '../../../../both/database.ts';
import { countedFrom, isDamaged, isWhole, reading, type Row } from './file.ts';
import { linesIn } from './pack.ts';

/** Reads a file of an area through, each line against its seal. `unread`: so many are not what was written. A packed one takes nothing in any more. */
export function lookThrough(path: string, area: string) {
  try {
    return reading(path, (file) => {
      let unread = 0;
      const whole = function* () {
        for (const [row, line] of linesIn(file)) if (isWhole(row, line)) yield countedFrom(row as Row); else unread += 1;
      };
      const counts = countsOf(area, whole());
      return { packed: !!file.prepare('select 1 from blocks limit 1').get(), counts, unread };
    });
  } catch (error) {
    if (!isDamaged(error) && !isShut(path, error)) throw error;
    return 'damaged';
  }
}
