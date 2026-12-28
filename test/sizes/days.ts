// Plays random days, as many as somebody wants, and says how often each trap was sprung and which seeds broke a sentence.
//   node test/sizes/days.ts [<days> [<first seed> [<acts of a day>]]]
// Of a day with something wrong the moves and what is true of each word go into a file.
// The seeds are shared out over as many processes as LEASE_CORES says, or over four.
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { randomDay } from '../../sim/days.ts';
import { asText } from '../../sim/saved.ts';
import { DAYS } from '../../sim/worlds/days.ts';

const [days = 100, first = 1, acts = 25, step = 0] = process.argv.slice(2, 6).map(Number);
const red = process.argv[6] ?? mkdtempSync(join(tmpdir(), 'red-days-'));
const cores = Number(process.env.LEASE_CORES ?? 4);
if (step) {
  for (let seed = first; seed < first + days; seed += step) {
    const { wrong, counts, journal, truth } = await randomDay(DAYS, `${seed}`, acts).catch((error: Error) => ({ wrong: [String(error.stack)], counts: {}, journal: undefined, truth: undefined }));
    if (wrong.length) writeFileSync(join(red, `${seed}.json`), asText({ seed, wrong, journal, truth }));
    console.log(JSON.stringify({ seed, wrong, counts }));
  }
} else {
  const parts = Array.from({ length: cores }, (_, n) => spawn(process.execPath, [fileURLToPath(import.meta.url), `${days - n}`, `${first + n}`, `${acts}`, `${cores}`, red], { stdio: ['ignore', 'pipe', 'inherit'] }));
  const all = (await Promise.all(parts.map(({ stdout }) => text(stdout)))).join('').trim().split('\n').map((line) => JSON.parse(line) as { seed: number; wrong: string[]; counts: Record<string, number> });
  const counts = new Map<string, { times: number; days: number }>();
  for (const { counts: its } of all) for (const [what, n] of Object.entries(its)) {
    const { times, days } = counts.get(what) ?? { times: 0, days: 0 };
    counts.set(what, { times: times + n, days: days + Number(n > 0) });
  }
  console.table(Object.fromEntries([...counts].toSorted()));
  for (const { seed, wrong } of all.toSorted((a, b) => a.seed - b.seed)) if (wrong.length) console.log(`seed ${seed}, ${wrong.length} wrong, all of it in ${join(red, `${seed}.json`)}. To play it: node test/sizes/days.ts 1 ${seed} ${acts}\n  ${wrong.slice(0, 3).map((one) => one.slice(0, 400)).join('\n  ')}`);
  console.log(`${all.length} days, ${all.filter(({ wrong }) => wrong.length).length} with something wrong`);
  if (!readdirSync(red).length) rmdirSync(red);
  process.exitCode = Number(all.length !== days || all.some(({ wrong }) => wrong.length));
}
