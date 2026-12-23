import { makeReader } from '../app/reader.ts';
import { linesDoor } from '../doors/lines.ts';

const reader = makeReader(process.env.AREA ?? '');
await linesDoor(async () => (line) => reader(line));
