import { existsSync, readFileSync } from 'node:fs';
import { homedir, setPriority } from 'node:os';
import { withinLimits } from '../../both/limits.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { floorBy, makeLists } from '../app/lists.ts';
import { linesDoor } from '../doors/lines.ts';
import { listsIn } from '../older/adapters/older-lists/folder.ts';
import { stretchFrom } from '../records/adapters/records/stretch.ts';
import { readingAnewIn } from '../records/adapters/reading-anew/files.ts';

withinLimits();
const [, , folder = ''] = process.argv;
// Everybody else on this computer goes first.
setPriority(19);
const olderFloor = `${homedir()}/.local/share/records-room/older-floor.txt`;
await linesDoor(async () => {
  const floor = floorBy(existsSync(olderFloor) ? readFileSync(olderFloor, 'utf8') : undefined);
  const lists = makeLists({ clock: systemClock, reading: readingAnewIn(folder, stretchFrom), lists: (where) => listsIn(where, floor), floor });
  return (line) => lists(line as Parameters<typeof lists>[0]);
});
