// Lets an older archive hand over what it has to a store of its own, and holds that against the lists of the older archive.
//   node test/sizes/older-week.ts --folder <one that is not there> --lists <folder> --area <name> [--area <name>] [--free <GiB>] [--minute <ms>] [--from <day>] [--to <day>] [--keep] -- <program> [<what it is started with>]
// The folder gets a home, cards, a port, a passphrase that nobody knows and the file of the tool, all of them for this trial. It is taken away at the end, and nothing else is.
// All comes in once, with a taker that is killed on the way. Then what came is taken away, and it all comes in once more.
// A program or a script that others may write is not started, as a file of a Git checkout often is. What it is started with gets the rights for that here.
// It prints counts, and never a word or a name of a thing.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { signOf } from '../../src/both/areas/offers.ts';
import type { Reached } from '../../src/both/line/offers.ts';
import { recordsIn } from '../../src/store/records/adapters/records/weeks.ts';
import { hasChosen } from '../driver/person.ts';
import { startedStore } from '../driver/store.ts';
import { startedTaker } from '../driver/taker.ts';

const { values, positionals: start } = parseArgs({ allowPositionals: true, options: { folder: { type: 'string' }, lists: { type: 'string' }, area: { type: 'string', multiple: true, default: [] }, free: { type: 'string' }, minute: { type: 'string', default: '10000' }, from: { type: 'string' }, to: { type: 'string' }, keep: { type: 'boolean', default: false } } });
const { folder, lists, area: areas, free, from, to, keep } = values;
const days = { ...from === undefined ? {} : { from }, ...to === undefined ? {} : { to } };
const minute = Number(values.minute);
if (!folder || !lists || !areas.length || !start[0]?.startsWith('/')) throw new Error('it takes --folder, --lists, --area and, behind --, a program by its whole way');

type Line = { kind: string; area: string; apart: boolean; size: string; sum: string };
for (const path of start.filter((one) => one.startsWith('/'))) {
  const facts = statSync(path, { throwIfNoEntry: false });
  if (!facts?.isFile() || (facts.mode & 0o022) === 0 && [process.getuid!(), 0].includes(facts.uid)) continue;
  if (facts.uid !== process.getuid!()) throw new Error(`the taker does not start ${path}, for it belongs to another account`);
  chmodSync(path, facts.mode & 0o755);
  console.log(`Others could write ${path}, and the taker starts no such program. Now they cannot.`);
}

/** What the list of the older archive says of each thing. A thing with several texts has a line for each. */
const listed = readFileSync(join(lists, 'things.tsv'), 'utf8').split('\n').filter(Boolean).map((line): Line & { id: string } => {
  const [kind = '', id = '', , area = '', , apart = '', size = '', sum = ''] = line.split('\t');
  // What waits for the person's word says for which one, and has no area yet.
  return { kind, id, area: area.startsWith('waits:') ? '' : area, apart: apart !== '', size, sum };
});
const nameOf = ({ kind, id, sum }: { kind: string; id: string; sum: string }) => JSON.stringify([kind, id, sum]);

const home = resolve(folder);
// It fails when somebody has such a folder already, so nothing of theirs is ever taken away.
mkdirSync(home, { mode: 0o700 });
const own = join(home, '.local/share/records-room');
const cards = join(home, '.config/areas');
const running = new Set<{ kill(): Promise<void> }>();
const stop = async () => { for (const one of [...running].toReversed()) { await one.kill(); running.delete(one); } };

type Note = { tools?: Record<string, Reached>; free?: number };
const reachedIn = (note: Record<string, unknown>) => (note as Note).tools?.older;
const isDone = (note: Record<string, unknown>) => { const its = reachedIn(note); return its !== undefined && (its.last === undefined || its.here >= its.last); };
const PATIENCE = 24 * 60 * 60_000;

/** `cut`: the taker is killed once after its first word of what came, and started again. */
async function comesIn(cut: boolean) {
  const began = performance.now();
  const store = await startedStore(home);
  running.add(store);
  let taker = startedTaker(home, store.port, minute);
  running.add(taker);
  if (cut) {
    await taker.noted(PATIENCE, (note) => reachedIn(note) !== undefined);
    await taker.kill();
    running.delete(taker);
    taker = startedTaker(home, store.port, minute);
    running.add(taker);
  }
  const reached = reachedIn(await taker.noted(PATIENCE, isDone))!;
  await stop();
  const { stdout } = spawnSync('du', ['-sk', join(home, 'areas')], { encoding: 'utf8' });
  console.log(`\nAll of it came within ${((performance.now() - began) / 60_000).toFixed(1)} minutes, and takes ${(Number.parseInt(stdout) / 1024).toFixed(0)} MB.`);
  return reached;
}

const summed = (bytes: string) => createHash('sha256').update(bytes).digest('hex');
/** The checksums by which the list knows a thing: that of its text as the older archive had it, and that of its words where they stand beside that. A long text stands as its file. */
function sumsIn({ sum, files, ...thing }: Record<string, unknown>) {
  const [original, words] = ['original', 'words'].map((name) => typeof thing[name] === 'string' ? summed(thing[name])
    : (Array.isArray(files) ? files as { of?: unknown; sum?: string }[] : []).find(({ of }) => of === name)?.sum);
  const own = original ?? words;
  return { own: typeof sum === 'string' ? sum : own === undefined ? '' : `sha256:${own}`, ...original !== undefined && words !== undefined ? { beside: words } : {} };
}

/** Everything that stands in the records, by its name in the list, and how much of it stands twice or outside the folder for it. */
async function standing() {
  const records = recordsIn(home);
  const here = new Map<string, { area: string; apart: boolean }>();
  let [twice, outside, unread, bytes] = [0, 0, 0, 0];
  const files = { named: 0, gone: 0 };
  try {
    for (const area of await records.areas()) {
      const name = areas.find((one) => area.startsWith(signOf(one))) ?? '';
      for (const file of Object.keys(await records.files(area))) {
        for (let from: number | undefined = 0; from !== undefined;) {
          const read = await records.after(area, file, from, 500, 16 * 1024 * 1024);
          if (typeof read === 'string') { unread += 1; break; }
          unread += read.unread.length;
          for (const piece of read.pieces) {
            if (!area.includes('/older')) outside += 1;
            const thing = JSON.parse(piece.text) as Record<string, unknown>;
            const [kind, id, { own, beside }] = [String(thing.kind), String(thing.id), sumsIn({ ...thing, files: piece.files })];
            for (const its of [nameOf({ kind, id, sum: own }), ...beside === undefined ? [] : [nameOf({ kind, id: `${id}/file/${summed('words')}`, sum: `sha256:${beside}` })]]) {
              const version = JSON.stringify([its, piece.version]);
              twice += Number(here.has(version));
              here.set(version, { area: name, apart: area.endsWith('/apart') });
            }
            bytes += Buffer.byteLength(piece.text);
            for (const one of piece.files ?? []) {
              if (!('sum' in one)) continue;
              files.named += 1;
              files.gone += Number(!readdirSync(join(home, 'areas', area, 'files')).includes(one.sum));
            }
          }
          from = Math.max(...read.pieces.map(({ number }) => number), ...read.unread, 0) || undefined;
        }
      }
    }
  } finally {
    records.close();
  }
  return { here, twice, outside, unread, bytes, files };
}

/** Has the shipped programs write the lists of what stands here, and hold them against those of the older archive. */
async function shippedLists(what: string) {
  const ours = join(home, 'lists');
  const records = recordsIn(home);
  const upTo = await records.last();
  records.close();
  const run = (name: string, typed: string[], input = '') => spawnSync(process.execPath, [`src/store/programs/${name}.ts`, ...typed], { env: { HOME: home, PATH: process.env.PATH }, input, encoding: 'utf8' });
  const wrote = run('lists', [home], `${JSON.stringify({ n: 1, ask: { folder: ours, areas, zone: 'UTC', withApart: true, upTo, ...days } })}\n`);
  const compared = run('compare-lists', [ours, resolve(lists!)]);
  console.log(`\n${what}, by the shipped lists (${wrote.status}, ${compared.status}):\n${compared.stdout}${wrote.stderr}${compared.stderr}`);
  // What nobody knows the area of waits for the person's word, and is no fault.
  return wrote.status !== 0 || compared.status === 2 ? 1 : readFileSync(join(ours, 'differences.tsv'), 'utf8').split('\n').filter((line) => line && !line.startsWith('waits\t')).length;
}

/** Says how both stand to each other, and gives how much differs. */
async function compare(what: string, { here: upTo, last, later, unread: strange = [] }: Reached) {
  const { here, twice, outside, unread, bytes, files } = await standing();
  const byName = Map.groupBy([...here], ([version]) => (JSON.parse(version) as [string])[0]);
  const table: Record<string, Record<string, number>> = {};
  const seen = new Set<string>();
  let differs = twice + outside + unread + files.gone + strange.length;
  for (const line of listed) {
    const row = table[line.kind] ??= { listed: 0, here: 0, 'without an area': 0, missing: 0, 'another area': 0, 'apart in one alone': 0 };
    const add = (name: string) => { row[name] = (row[name] ?? 0) + 1; };
    add('listed');
    const its = byName.get(nameOf(line));
    seen.add(nameOf(line));
    if (!line.area && !its) add('without an area');
    else if (!its) { add('missing'); differs += 1; }
    else {
      add('here');
      if (its.some(([, one]) => one.area !== line.area)) { add('another area'); differs += 1; }
      if (its.some(([, one]) => one.apart !== line.apart)) { add('apart in one alone'); differs += 1; }
    }
  }
  const more = [...byName.keys()].filter((name) => !seen.has(name)).length;
  differs += more;
  console.log(`\n${what}: asked up to ${upTo} of ${last ?? upTo}, ${later.length} wait, ${strange.length} cannot be read`);
  console.table(table);
  console.log(`${here.size} stand here with ${bytes} bytes of text. ${more} are in no list, ${twice} stand twice, ${outside} outside the folder for them, ${unread} cannot be read back. ${files.named} files are named, ${files.gone} of them are not there.`);
  return differs;
}

try {
  mkdirSync(cards, { recursive: true });
  mkdirSync(join(own, 'tools'), { recursive: true, mode: 0o755 });
  writeFileSync(join(cards, 'This computer.txt'), 'harbor\n');
  for (const [n, name] of areas.entries()) writeFileSync(join(cards, `${n}.json`), JSON.stringify({ area: 1, name, agents_on: ['this computer'], sources: [{ kind: 'older', on: 'this computer' }] }));
  if (free !== undefined) writeFileSync(join(own, 'older-floor.txt'), `${free}\n`);
  writeFileSync(join(own, 'tools/older.json'), JSON.stringify({ tool: 'an older archive', start, older: true }), { mode: 0o644 });
  hasChosen(home);
  const first = await comesIn(true);
  let differs = await compare('Once', first) + await shippedLists('Once');
  for (const area of readdirSync(join(home, 'areas'))) rmSync(join(home, 'areas', area, 'older'), { recursive: true, force: true });
  const again = await comesIn(false);
  differs += await compare('Once more, after its folder was taken away', again) + await shippedLists('Once more');
  console.log(differs ? `\n${differs} differences` : '\nnothing differs');
  process.exitCode = Number(differs > 0);
} finally {
  await stop();
  if (!keep) rmSync(home, { recursive: true, force: true });
}
