import { existsSync, readFileSync } from 'node:fs';
import { setPriority } from 'node:os';
import { withinLimits } from '../../both/limits.ts';
import { placesOf } from '../../both/places.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { floorBy, makeLists } from '../app/lists.ts';
import { linesDoor } from '../doors/lines.ts';
import { listsIn } from '../older/adapters/older-lists/folder.ts';
import { stretchFrom } from '../records/adapters/records/stretch.ts';
import { readingAnewIn } from '../records/adapters/reading-anew/files.ts';

withinLimits();
const [, , home = ''] = process.argv;
const { archive, olderFloor } = placesOf(home);
// Everybody else on this computer goes first.
setPriority(19);
await linesDoor(async () => {
  const floor = floorBy(existsSync(olderFloor) ? readFileSync(olderFloor, 'utf8') : undefined);
  const lists = makeLists({ clock: systemClock, reading: readingAnewIn(archive, stretchFrom), lists: (where) => listsIn(where, floor), floor });
  return (line) => lists(line as Parameters<typeof lists>[0]);
});
