import { resolve } from 'node:path';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeReader } from '../app/reader.ts';
import { linesDoor } from '../doors/lines.ts';
import { givenIn } from '../handing/adapters/given/file.ts';
import { isSound, pickedFrom } from '../records/adapters/records/picked.ts';
import { readingIn } from '../records/adapters/reading/files.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsIn } from '../search/adapters/index/words.ts';

/** That of the area, two below that of the archive. */
const [, , folder = ''] = process.argv;
const archive = resolve(folder, '../..');
const reader = makeReader({ clock: systemClock, chance: systemChance, index: wordsIn(filesIn(folder)), reading: readingIn(archive, pickedFrom, isSound), given: givenIn(archive) }, process.env.AREA ?? '');
await linesDoor(async () => (line) => reader(line));
