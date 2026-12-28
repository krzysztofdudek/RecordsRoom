// The writer killed at every single call that changes one of its files, before it and in the middle of each write, and with a
// disk that is full from there on. The next one is killed as well, or finds the disk still full. The one after that has
// everything that was said to be here, and holds what one that was never disturbed holds. Linux only, with gcc, and
// quick only where a sync costs nothing.
//   TMPDIR=/dev/shm node test/sizes/kills.ts [kill|half|full|all [<calls of each part> [<seed>]]]
// With a number of calls each part is cut into so many stretches, and the seed says which call of each stretch is taken.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { signOf } from '../../src/both/areas/offers.ts';
import { piecesIn } from '../../src/store/records/adapters/records/pack.ts';
import { AT_CALL } from './at-call.ts';

/** Small, so that a file is full after two things. */
const FULL = 6000;
type Line = { at: string; line: { do: string; things?: { id: string; area: string }[] } };
const scratch = mkdtempSync(join(tmpdir(), 'kills-'));
const LIBRARY = join(scratch, 'at-call.so');

const thing = (id: string, area: string, said?: string) => ({ area, source: 'claude-code', place: `${area} 1`, id, version: '1', ...said ? { said: `2026-${said}T08:00:00.000Z` } : {}, text: `${id} ${id === 'half' ? '\ud83d' : ''}${'After the audit, the pilot store starts on Monday. '.repeat(80)}` });
const take = (day: string, ...things: { id: string; area: string }[]): Line => ({ at: `2026-12-${day}T08:00:00.000Z`, line: { do: 'take', computer: 'kestrel', things } } as Line);
const tidy = (day: string): Line => ({ at: `2026-12-${day}T09:00:00.000Z`, line: { do: 'tidy' } });
/** Of an older archive, with weeks and areas that take turns, so that they are not written in the order in which they came. */
const older = Array.from({ length: 12 }, (_, n) => ({ ...thing(`older ${n}`, n % 2 ? 'Studio' : 'Halden', ['11-03', '10-06', '11-03', '09-01'][n % 4]), source: 'older', moved: true }));
/** One thing alone, and a delivery over two areas, two weeks and more than a full file, with one in the middle that is refused. Then a delivery of an older archive. */
const LINES = [
  take('15', thing('one', 'Halden')),
  take('15', thing('two', 'Studio'), thing('three', 'Halden'), thing('half', 'Halden'), thing('old', 'Halden', '11-03'), thing('five', 'Halden'), thing('six', 'Halden')),
  take('15', ...older), tidy('15'), take('16', thing('one', 'Halden'), thing('four', 'Halden')), tidy('23'),
];
const answerTo = ({ line: { things } }: Line) => things?.map(({ id }) => id === 'half' ? 'unreadable' : 'here').join(' ') ?? 'tidied';

function start(folder: string, at = 0, how = 'none') {
  const env = { ...process.env, LD_PRELOAD: LIBRARY, ARCHIVE: folder, TRACE: `${folder}.trace`, AT: `${at}`, HOW: how };
  const program = spawn(process.execPath, ['--no-warnings', 'test/sizes/writer-at.ts', folder, `${FULL}`], { env, stdio: ['pipe', 'pipe', 'ignore'] });
  const answers = createInterface({ input: program.stdout })[Symbol.asyncIterator]();
  program.stdin.on('error', () => { /* it has ended, and the next answer says so */ });
  const gone = once(program, 'close');
  return {
    ask: async (line: Line) => {
      program.stdin.write(`${JSON.stringify(line)}\n`);
      return (await answers.next()).value as string | undefined;
    },
    kill: async () => {
      program.kill('SIGKILL');
      await gone;
    },
  };
}

const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder) : [];
const rows = (path: string, ask: string) => {
  const file = new DatabaseSync(path);
  const all = file.prepare(ask).all().map((row) => Object.values(row).join(' '));
  file.close();
  return all;
};

/** What the writer says to a line, and a tidy goes on until nothing is left to pack. */
async function told(writer: ReturnType<typeof start>, line: Line) {
  let said = await writer.ask(line);
  while (said === 'packed') said = await writer.ask(line);
  return said;
}

/** Everything that stands in an archive but the numbers, for a killed writer goes on with the next thousand. */
function held(folder: string) {
  const areas = namesIn(join(folder, 'areas')).toSorted().flatMap((area) => [join(folder, 'areas', area), join(folder, 'areas', area, 'older')]).filter((area) => existsSync(join(area, 'register.sqlite')));
  const numbers: number[] = [];
  const files = areas.flatMap((area) => namesIn(join(area, 'records')).filter((name) => !/-(wal|shm)$/.test(name)).toSorted().map((name) => {
    const file = new DatabaseSync(join(area, 'records', name));
    const pieces = [...piecesIn(file)].map(([{ number, ...piece }]) => {
      numbers.push(number);
      return piece;
    });
    const packed = !!file.prepare('select 1 from blocks limit 1').get();
    file.close();
    return { name, packed, pieces };
  }));
  if (new Set(numbers).size !== numbers.length) throw new Error('a number was given twice');
  const registers = areas.map((area) => rows(join(area, 'register.sqlite'), 'select sum from things order by sum'));
  return { files, registers, places: rows(join(folder, 'places.sqlite'), 'select sum, area, computer from stands order by sum, number') };
}

const traceOf = (folder: string) => readFileSync(`${folder}.trace`, 'utf8').trim().split('\n').map((line) => line.split(/ (.*)/) as [string, string]);

/** The new weeks and folders whose names may not be on the disk itself, for the folder above them was not synced since. */
function unsettled(folder: string) {
  const trace = traceOf(folder);
  const first = (path: string, at: number) => trace.findIndex(([what, where]) => what === 'name' && where === path) === at;
  return trace.filter(([what, path], at) => (what === 'folder' && path.includes('/areas') || path.endsWith('.sqlite') && first(path, at)) && !trace.slice(at).some(([then, where]) => then === 'sync' && where === dirname(path)));
}

/** The new names that were given before it was on the disk that what stood under them is gone. A power cut could bring it back beside the new file. */
function tooEarly(folder: string) {
  const trace = traceOf(folder);
  return trace.filter(([what, path], at) => {
    const removed = trace.findLastIndex(([before, where], when) => when < at && before === 'remove' && where.startsWith(path));
    return what === 'name' && removed >= 0 && !trace.slice(removed, at).some(([then, where]) => then === 'sync' && where === dirname(path));
  });
}

/** The scenes: an archive in which nothing is yet, and one that a killed writer left, whose register and places are gone. */
async function scene(name: string) {
  const folder = join(scratch, name);
  mkdirSync(join(folder, '.oma/areas'), { recursive: true });
  for (const area of ['Halden', 'Studio']) writeFileSync(join(folder, '.oma/areas', `${area}.json`), JSON.stringify({ area: 1, name: area, agents_on: ['this computer'], sources: [{ kind: 'older', on: 'this computer' }] }));
  writeFileSync(`${folder}.trace`, '');
  if (name === 'new') return folder;
  const writer = start(folder);
  for (const line of LINES.slice(0, 2)) await writer.ask(line);
  await writer.kill();
  for (const lost of [folder, ...readdirSync(join(folder, 'areas')).map((area) => join(folder, 'areas', area))]) {
    for (const file of readdirSync(lost)) if (/^(places|register)/.test(file)) rmSync(join(lost, file));
  }
  return folder;
}

async function all(folder: string) {
  const writer = start(folder);
  await writer.ask({ at: LINES[0]!.at, line: { do: 'look' } });
  const found = held(folder).files.flatMap(({ pieces }) => pieces.map(({ id }) => id));
  for (const [at, line] of LINES.entries()) {
    const said = await told(writer, line);
    if (said !== answerTo(line)) throw new Error(`${line.line.things?.map(({ id }) => id).join(' ') ?? 'tidy'} got ${said}`);
    const later = LINES.slice(at + 1).flatMap((one) => one.line.things?.map(({ area }) => area) ?? []);
    const last = line.line.things?.map(({ area }) => area).filter((area) => !later.includes(area)) ?? [];
    const open = last.length ? unsettled(folder).filter(([, path]) => last.some((area) => path.includes(signOf(area)))) : [];
    if (open.length) throw new Error(`here, and lost in a power cut: ${open.join(' ')}`);
  }
  await writer.kill();
  return { found, held: JSON.stringify(held(folder)) };
}

/** The calls at which a disturbance differs from the one at the next call. A kill loses nothing that waits for the sync of a file. */
const AT = { kill: /^(?!sync .*sqlite)/, half: /^write/, full: /^(write|make|folder)/ };

const [, , asked = 'all', most = '', seed = `${Date.now()}`] = process.argv;
/** One call of each stretch, or all when no number was given. */
function some(calls: number[], part: string) {
  const count = Number(most) || calls.length;
  if (count >= calls.length) return calls;
  const chance = (n: number) => createHash('sha256').update(`${seed} ${part} ${n}`).digest().readUInt32BE() / 2 ** 32;
  return Array.from({ length: count }, (_, n) => calls[Math.floor((n + chance(n)) * calls.length / count)]!);
}

/** False when the run went on to its end. */
async function disturbed(from: string, calm: string, at: number, how: keyof typeof AT) {
  const folder = join(scratch, `${how} ${from.split('/').at(-1)} ${at}`);
  cpSync(from, folder, { recursive: true });
  writeFileSync(`${folder}.trace`, readFileSync(`${from}.trace`, 'utf8').replaceAll(`${from}/`, `${folder}/`));
  const here: string[] = [];
  const live = async (...until: [number, string]) => {
    const writer = start(folder, ...until);
    let said: string | undefined = '';
    for (const line of LINES) {
      said = await told(writer, line);
      if (said === answerTo(line)) here.push(...line.line.things?.map(({ id }) => id).filter((id) => id !== 'half') ?? []);
      if (said === undefined) break;
    }
    await writer.kill();
    return said === undefined;
  };
  const ended = await live(at, how);
  // Each second kill falls somewhere else, over the length of a start and a few lines.
  await (how === 'full' ? live(1, 'full') : live(1 + at * 37 % 300, 'kill'));
  try {
    const { found, held: then } = await all(folder);
    const lost = here.filter((id) => !found.includes(id));
    if (lost.length) throw new Error(`said to be here and gone: ${lost.join(' ')}`);
    const early = tooEarly(folder);
    if (early.length) throw new Error(`a name given too early for a power cut: ${early.join(' ')}`);
    if (then !== calm) throw new Error(`holds something else\n${then.slice(0, 600)}\n${calm.slice(0, 600)}`);
  } catch (error) {
    throw new Error(`${how} at call ${at} of ${from.split('/').at(-1)}: ${(error as Error).message}`);
  }
  for (const gone of [folder, `${folder}.trace`]) rmSync(gone, { recursive: true });
  return ended;
}

try {
  const began = performance.now();
  if (Number(most)) console.log(`with the seed ${seed}`);
  writeFileSync(join(scratch, 'at-call.c'), AT_CALL);
  execFileSync('gcc', ['-shared', '-fPIC', '-O1', '-w', '-o', LIBRARY, join(scratch, 'at-call.c'), '-ldl']);
  const wrong: string[] = [];
  for (const name of ['new', 'old']) {
    const from = await scene(name);
    const calmly = `${from} calm`;
    cpSync(from, calmly, { recursive: true });
    writeFileSync(`${calmly}.trace`, '');
    const { held: calm } = await all(calmly);
    const trace = readFileSync(`${calmly}.trace`, 'utf8').trim().split('\n');
    for (const how of (asked === 'all' ? Object.keys(AT) : [asked]) as (keyof typeof AT)[]) {
      const every = trace.flatMap((call, at) => AT[how].test(call) ? [at + 1] : []);
      const calls = some(every, `${name} ${how}`);
      const count = calls.length;
      let ended = 0;
      await Promise.all(Array.from({ length: availableParallelism() }, async () => {
        for (let at = calls.pop(); at; at = calls.pop()) await disturbed(from, calm, at, how).then((one) => { ended += Number(one); }, (error: Error) => { wrong.push(error.message); });
      }));
      console.log(`${name}, ${how}: at ${count} of ${every.length} calls, ended ${ended} times, ${wrong.length} wrong so far`);
    }
  }
  console.log(`${wrong.length ? `${wrong.length} WRONG\n${wrong.slice(0, 8).join('\n')}` : 'the same each time'}; ${((performance.now() - began) / 1000).toFixed(0)} s`);
  process.exitCode = wrong.length ? 1 : 0;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
