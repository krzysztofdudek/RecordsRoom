// Plays a small day and writes the world as it stands at its end, with the moves that led there and what is true of each word.
// Once for each release that writes another form, and no file is written a second time.
//   node test/sizes/save-world.ts > test/saved-worlds/<number>.json
import { openDay, type Act } from '../../sim/days.ts';
import { asText } from '../../sim/saved.ts';
import { DAYS } from '../../sim/worlds/days.ts';

const { act, evening, world, on } = await openDay(DAYS, 'saved');
for (const what of ['types', 'answers', 'sends', 'goes', 'types', 'takesBack', 'cuts', 'changes', 'works', 'opens', 'beginsEmpty'] satisfies Act[]) await act(what);
const { wrong, truth, journal } = await evening();
if (wrong.length) throw new Error(wrong.join('\n'));
// Something still waits with the taker.
await on.taker('unplugs', true);
await (on.taker as (...what: unknown[]) => Promise<void>)('t3', 'says', truth.words[0]!.thread, 'waits', 'The last lamp is out');
await world.pass(120);
console.log(asText({ journal, truth, world: world.saves() }));
