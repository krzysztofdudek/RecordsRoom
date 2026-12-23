// Proves the law. Lays out the clean cases in an empty folder, which must pass whole, then plants one fault at a time and
// says whether the rule meant for it named it. Needs no code of the product.
//   node .lawcheck/faults/run.mjs [<part of a rule, a file or a sentence>]
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAULTS } from './planted.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const CLEAN = readFileSync(join(root, '.lawcheck/faults/clean.txt'), 'utf8').split(/^=== /m).slice(1).map((part) => [part.slice(0, part.indexOf('\n')), part.slice(part.indexOf('\n') + 1)]);
const where = process.argv[2] ?? '';
const faults = FAULTS.filter(({ what, by = 'nothing', at = '' }) => `${by} ${at} ${what}`.includes(where));

const folders = [];
process.on('exit', () => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));
const write = (folder, path, text) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); };

function ground() {
  const folder = mkdtempSync(join(tmpdir(), 'law-'));
  folders.push(folder);
  cpSync(join(root, '.lawcheck'), join(folder, '.lawcheck'), { recursive: true });
  write(folder, 'docs/architecture.md', readFileSync(join(root, 'docs/architecture.md'), 'utf8'));
  for (const [path, text] of CLEAN) write(folder, path, text);
  spawnSync('git', ['init', '-q'], { cwd: folder });
  return folder;
}

function plant(folder, { at, add, swap, drop, files = {} }) {
  const before = new Map();
  const read = (path) => existsSync(join(folder, path)) ? readFileSync(join(folder, path), 'utf8') : undefined;
  const put = (path, text) => { if (!before.has(path)) before.set(path, read(path)); if (text === undefined) rmSync(join(folder, path)); else write(folder, path, text); };
  for (const [path, text] of Object.entries(files)) put(path, `${text}\n`);
  if (add) put(at, `${read(at) ?? ''}${add}\n`);
  if (swap) { if (read(at)?.split(swap[0]).length !== 2) throw new Error(`"${swap[0]}" does not stand once in ${at}`); put(at, read(at).replace(swap[0], () => swap[1])); }
  if (drop) put(at, undefined);
  return () => { for (const [path, text] of before) if (text === undefined) rmSync(join(folder, path)); else write(folder, path, text); };
}

const check = (folder, args) => new Promise((resolve) => {
  const child = spawn('lawcheck', ['check', ...args, '--json'], { cwd: folder, env: { ...process.env, LAWCHECK_BASE: '' } });
  let [out, bad] = ['', ''];
  child.stdout.on('data', (part) => { out += part; });
  child.stderr.on('data', (part) => { bad += part; });
  child.on('close', (code) => resolve({ code, bad, found: code === 0 || code === 1 ? JSON.parse(out).findings.map(({ rule, code: name, file, message }) => ({ name: rule ?? name, file, message })) : [], said: `${out}${bad}` }));
});
const lines = (found) => found.map(({ name, file, message }) => `       ${name}  ${file}: ${message}`).join('\n');

/** One run judges many faults, as long as no two of them touch one file. A fault that changes the law, its exceptions or the document, or takes a file away, stands alone. */
const alone = ({ at = '', drop, files }) => drop || files || at.startsWith('.lawcheck/') || at === 'docs/architecture.md';
const batches = [];
for (const fault of faults) {
  const room = !alone(fault) && batches.find((batch) => batch.shared && Boolean(batch.faults[0].by) === Boolean(fault.by) && !batch.faults.some(({ at }) => at === fault.at));
  if (room) room.faults.push(fault); else batches.push({ shared: !alone(fault), faults: [fault] });
}

const answers = new Map();
async function judge(folder, some) {
  const mends = some.map((fault) => plant(folder, fault));
  const files = some.map(({ at, seen = at }) => seen);
  const { code, found, said } = await check(folder, some[0].by ? files : ['--full', '--strict']);
  mends.reverse().forEach((mend) => mend());
  const touched = some.flatMap(({ at, files: more = {} }) => [at, ...Object.keys(more)]);
  for (const fault of some) {
    const { by, at, seen = at, files: more = {} } = fault;
    const mine = by ? found.filter(({ file }) => file === seen) : found.filter(({ file }) => [at, ...Object.keys(more)].includes(file) || !touched.includes(file));
    answers.set(fault, { right: by ? code === 1 && mine.some(({ name }) => name === by) : code < 2 && !mine.length, found: mine, said: by ? `nothing was found in ${seen}` : said });
  }
}

const jobs = Math.max(1, Math.min(batches.length, 4));
const [first, ...rest] = Array.from({ length: jobs }, ground);
const calm = await check(first, ['--full', '--strict']);
if (calm.code !== 0) { console.log(`The clean cases break the law, so no planted fault can prove anything.\n${lines(calm.found) || calm.said}`); process.exit(1); }
const waiting = [...batches];
await Promise.all([first, ...rest].map(async (folder) => { for (let batch = waiting.shift(); batch; batch = waiting.shift()) await judge(folder, batch.faults); }));
const count = (some) => `${some.filter((fault) => answers.get(fault).right).length} of ${some.length}`;
console.log(`${CLEAN.length} clean files pass. ${count(faults.filter(({ by }) => by))} planted faults caught by the rule meant for them, ${count(faults.filter(({ by }) => !by))} changes that are right left alone.`);
for (const fault of faults) {
  const { right, found, said } = answers.get(fault);
  if (!right || where) console.log(`${right ? 'ok    ' : 'MISSED'} ${fault.what}${fault.by ? `  (${fault.by})` : ''}${right ? '' : `\n${lines(found) || said}`}`);
}
const unproved = readdirSync(join(root, '.lawcheck/rules')).filter((name) => name.endsWith('.mjs')).map((name) => name.slice(0, -4)).filter((rule) => !FAULTS.some(({ by }) => by === rule));
if (unproved.length) console.log(`No fault is planted for ${unproved.join(', ')}.`);
process.exitCode = !unproved.length && faults.every((fault) => answers.get(fault).right) ? 0 : 1;
