import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { stderrLog } from '../../both/faults/adapters/log/stderr.ts';
import { withinLimits } from '../../both/limits.ts';
import { placesOf } from '../../both/places.ts';
import { compares, floorBy } from '../app/lists.ts';
import { listsIn } from '../older/adapters/older-lists/folder.ts';

// Compares the lists of `records older lists` with those that the older archive wrote. It opens no file of the archive.
//   node compare-lists.ts <folder of the lists> <folder of those of the older archive>
withinLimits();
const [, , ours, theirs, ...more] = process.argv;
// Node would print the words of what broke.
process.on('uncaughtException', () => { stderrLog.say('a call failed'); process.exit(2); });
const { olderFloor } = placesOf(homedir());
const floor = floorBy(existsSync(olderFloor) ? readFileSync(olderFloor, 'utf8') : undefined);
const { code, lines } = ours && theirs && !more.length ? compares({ lists: (folder) => listsIn(folder, floor), floor }, ours, theirs) : { code: 2, lines: ['It takes two folders: that of the lists, and that of those of the older archive.'] };
process.stdout.write(lines.map((line) => `${line}\n`).join(''));
process.exitCode = code;
