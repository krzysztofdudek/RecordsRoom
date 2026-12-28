// Plants one fault at a time in a copy of the project and says whether test/run.mjs went red for it.
//   node test/planted.mjs [<part of what a fault says>]
// Copies of the project take the faults side by side: as many as PLANTED_COPIES says, else as LEASE_CORES says (the cores
// that a job queue gave the run), else as the run may use processors.
// PLANTED_PART=2/4 takes the second of four parts: every fourth fault of the list, from the second.
// The test files that hold the words of a fault run first, by themselves, and all tests only when those do not say them. A
// file that is red by itself would catch everything, so each such choice of files has to be green before anything is planted.
// A run ends as soon as a failed test or a red group has said the words of the fault, and only then; without them it is
// whole. The calm run is always whole. A test that failed with the words is enough, also when a later one would hang.
// A run that the limit of time of test/run.mjs ended proves nothing. It is done once more, alone, after all others.
// No run judges the budget of time, but for the one with the fault that asks for it.
// The faults of the law are planted by .lawcheck/faults/run.mjs.
import { spawn } from 'node:child_process';
import { chmodSync, cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, constants, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAULTS } from './planted-faults.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const given = ['PLANTED_COPIES', 'LEASE_CORES'].find((name) => process.env[name]);
const asked = given ? Number(process.env[given]) : availableParallelism();
if (!Number.isInteger(asked) || asked < 1) { console.log(`${given} is "${process.env[given]}", and it takes a whole number from 1`); process.exit(1); }
const part = process.env.PLANTED_PART || '1/1';
const [, mine, parts] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(part)?.map(Number) ?? [];
const faults = FAULTS.filter(({ what }) => what.includes(process.argv[2] ?? '')).filter((_, n) => n % parts === mine - 1);
if (!(mine <= parts)) { console.log(`PLANTED_PART is "${part}", and it takes the form 2/4: which part, of how many`); process.exit(1); }
if (!faults.length) { console.log(`no planted fault to run in part ${part}`); process.exit(1); }
const place = mkdtempSync(join(tmpdir(), 'planted-'));
const running = new Set();
/** A test may take the permissions of its folders away, and a run that is broken off does not give them back. */
const unlock = (folder) => {
  try {
    chmodSync(folder, 0o700);
    for (const one of readdirSync(folder, { withFileTypes: true })) if (one.isDirectory()) unlock(join(folder, one.name));
  } catch { /* it is gone */ }
};
const remove = (folder) => {
  unlock(folder);
  // A program that is still ending may put something there meanwhile. It goes with the place of all copies.
  try { rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the same */ }
};
// A run starts programs of its own, so its whole group is ended.
process.on('exit', () => {
  for (const { pid } of running) try { process.kill(-pid, 'SIGKILL'); } catch { /* it has ended */ }
  remove(place);
});
// Whoever read the output has gone.
process.stdout.on('error', (error) => { if (error.code !== 'EPIPE') throw error; process.exit(1); });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(128 + constants.signals[signal]));

/** A copy of the project. Beside it stand the temporary folders of its runs, so that a run broken off leaves nothing. */
function copy(n) {
  const project = join(place, `${n}`, 'project');
  for (const path of ['src', 'sim', 'test', 'install', 'package.json', 'tsconfig.json'].filter((one) => existsSync(join(root, one)))) cpSync(join(root, path), join(project, path), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(project, 'node_modules'));
  return { project, runs: 0 };
}

const run = (where, env, files = []) => new Promise((done, failed) => {
  const { project } = where;
  // Each run has one of its own: what still ends from the run before may make the old one anew.
  const temporary = join(project, '..', `${++where.runs}`);
  mkdirSync(temporary);
  const child = spawn(process.execPath, ['test/run.mjs', ...files], { cwd: project, detached: true, stdio: ['ignore', 'pipe', 'pipe', 'pipe'], env: { ...process.env, PLANTED_BY: '', PLANTED_ANY_TIME: 'yes', TMPDIR: temporary, ...env } });
  running.add(child);
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (text) => { stdout += text; });
  child.stderr.setEncoding('utf8').on('data', (text) => { stderr += text; });
  let caughtAtOnce = false;
  child.stdio[3].on('data', () => {
    caughtAtOnce = true;
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has ended */ }
  });
  child.on('error', failed);
  child.on('close', (status) => {
    running.delete(child);
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* all of it has ended */ }
    remove(temporary);
    done({ status, stdout, stderr, caughtAtOnce, stopped: !caughtAtOnce && stdout.split('\n').includes('STOPPED by the limit of time') });
  });
});

const first = copy(0);
const names = join(place, 'names');
let calm = await run(first, { PLANTED_NAMES: names });
if (calm.stopped) calm = await run(first, { PLANTED_NAMES: names });
if (calm.status !== 0) { console.log(`red before anything was planted\n${calm.stdout}${calm.stderr}`); process.exit(1); }

const tests = globSync('test/**/*.test.ts', { cwd: root }).map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));
/** The test files that hold the words of a fault, or the one in which it is planted. A test that takes its name from its side holds only the rest of it. */
const holding = ({ at, by }) => {
  if (at?.endsWith('.test.ts')) return [at];
  const words = by.replace(/^(FAILED )?((real|simulated) )?/, '');
  return tests.filter(({ file, text }) => file === words || text.includes(words)).map(({ file }) => file);
};
// A test that got another name would let the fault pass for one that nobody caught, after two runs. `filledIn`: the words stand nowhere before the run.
const says = [readFileSync(names, 'utf8'), ...tests.flatMap(({ file, text }) => [file, text]), ...['test/run.mjs', 'test/driver/*.ts', 'sim/**/*.ts', 'src/both/faults/domain/*.ts'].flatMap((all) => globSync(all, { cwd: root })).map((file) => readFileSync(join(root, file), 'utf8'))];
const unsaid = faults.filter(({ by, filledIn }) => !filledIn && !says.some((text) => text.includes(by.replace(/^(FAILED|Fault:) /, ''))));
if (unsaid.length) { console.log(['no test says the words of these faults', ...unsaid.map(({ what, by }) => `${what}: "${by}"`)].join('\n')); process.exit(1); }

let caught = 0;

/** Plants one fault in a copy, takes it out again, and says how it went. */
async function plant(where, { what, at, add, swap, env, by }) {
  const path = at && join(where.project, at);
  const before = path && existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  if (swap && before?.split(swap[0]).length !== 2) return `LOST   ${what}: "${swap[0]}" does not stand once in ${at}`;
  let made;
  if (path) {
    made = mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, swap ? before.replace(swap[0], () => swap[1]) : `${before ?? ''}${add}\n`);
  }
  const isRight = ({ status, stdout, caughtAtOnce }) => caughtAtOnce || (status !== 0 && stdout.includes(by));
  const few = holding({ at, by });
  let ended = few.length ? await run(where, { ...env, PLANTED_BY: by }, few) : undefined;
  if (!ended || !ended.stopped && !isRight(ended)) ended = await run(where, { ...env, PLANTED_BY: by });
  const { stdout, stopped } = ended;
  // The folders made for the fault go too: what a copy holds must not depend on the faults it had before.
  if (path) { if (before === undefined) rmSync(made ?? path, { recursive: true }); else writeFileSync(path, before); }
  if (stopped) return { stopped: `STOPPED ${what}\n${stdout}` };
  const right = isRight(ended);
  caught += right;
  return right ? `ok     ${what}` : `MISSED ${what}\n${stdout}`;
}

const said = [];
const again = [];
let next = 0;
let told = 0;
// In the order of the list, each as soon as all before it are told.
const tell = (n, line) => {
  said[n] = line;
  while (said[told] !== undefined) console.log(said[told++]);
};
const copies = Array.from({ length: Math.min(asked, faults.length) }, (_, n) => (n ? copy(n) : first));
const choices = [...new Set(faults.map((one) => JSON.stringify(holding(one).filter((file) => existsSync(join(root, file))))))].map((one) => JSON.parse(one)).filter((files) => files.length);
await Promise.all(copies.map(async (where) => {
  for (let files = choices.pop(); files; files = choices.pop()) {
    let alone = await run(where, {}, files);
    if (alone.stopped) alone = await run(where, {}, files);
    if (alone.status !== 0) { console.log(`red by itself before anything was planted: ${files.join(' ')}\n${alone.stdout}${alone.stderr}`); process.exit(1); }
  }
}));
await Promise.all(copies.map(async (where) => {
  while (next < faults.length) {
    const n = next++;
    const line = await plant(where, faults[n]);
    if (line.stopped) again.push(n);
    else tell(n, line);
  }
}));
for (const n of again.sort((a, b) => a - b)) {
  const line = await plant(first, faults[n]);
  tell(n, line.stopped ?? line);
}
console.log(`${caught} of ${faults.length} planted faults caught`);
process.exitCode = caught === faults.length ? 0 : 1;
