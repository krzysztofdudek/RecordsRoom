import { signOf } from '../../both/areas/offers.ts';
import { placesOf } from '../../both/places.ts';
import { systemChance } from '../../both/time/adapters/chance/system.ts';
import { systemClock } from '../../both/time/adapters/clock/system.ts';
import { makeReader } from '../app/reader.ts';
import { linesDoor } from '../doors/lines.ts';
import { givenIn } from '../handing/adapters/given/file.ts';
import { isSound, pickedFrom } from '../records/adapters/records/picked.ts';
import { readingIn } from '../records/adapters/reading/files.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsIn } from '../search/adapters/index/words.ts';
import { vectorsIn } from '../search/adapters/vectors/files.ts';

const [, , home = ''] = process.argv;
const { archive, index } = placesOf(home);
const area = process.env.AREA ?? '';
const sign = signOf(area);
const reader = makeReader({ clock: systemClock, chance: systemChance, index: wordsIn(filesIn(`${index}/${sign}`)), vectors: vectorsIn(`${archive}/areas/${sign}`), reading: readingIn(archive, pickedFrom, isSound), given: givenIn(archive) }, area);
await linesDoor(async () => (line) => reader(line));
