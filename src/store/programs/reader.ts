import { makeReader } from '../app/reader.ts';
import { linesDoor } from '../doors/lines.ts';
import { filesIn } from '../search/adapters/index/files.ts';
import { wordsIn } from '../search/adapters/index/words.ts';

const [, , folder = ''] = process.argv;
const reader = makeReader(process.env.AREA ?? '', wordsIn(filesIn(folder)));
await linesDoor(async () => (line) => reader(line));
