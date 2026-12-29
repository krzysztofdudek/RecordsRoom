// The type check first, then the tests, within a budget, and where the time went.
//   node test/run.mjs                 everything there is
//   node test/run.mjs <test file>…    the type check of everything, then these files
// The type check is a part of the wall: Node takes the types out and never looks at them.
import { spawnSync } from 'node:child_process';
import { existsSync, globSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Processor time that all tests of behaviour may take. Only the person who owns the project raises it. */
const BUDGET_MS = 45_000;
/** One test that takes longer hangs. The tests themselves hold no deadlines. */
const TEST_HANGS_MS = 20_000;
const RUN_HANGS_MS = 180_000;
/** Far from UTC, so that a day or an hour taken from the zone of the machine shows. */
const ZONE = 'Pacific/Kiritimati';
/** A group that has to be there has tests in every state of the project. One that is ours runs in test/runner.mjs, the others in Node's own runner. */
const GROUPS = [
  { name: 'behaviour', pattern: 'test/behaviour/**/*.test.ts', needed: true, isOurs: true },
  { name: 'contracts', pattern: 'test/contracts/**/*.test.ts', needed: true },
  { name: 'whole', pattern: 'test/{programs,wall}/**/*.test.ts', needed: false },
];
/** `only` in any of its spellings. It keeps the tests beside it from running, and nothing says so. */
const ONLY = /\brunOnly\b|\.\s*only\b|['"`]only['"`]|[{,]\s*only\s*(as\s+\w+\s*)?[:,}]/;

const root = fileURLToPath(new URL('../', import.meta.url));
const asked = process.argv.slice(2);
const began = performance.now();
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
/** Set by test/planted.mjs alone: the words that a planted fault has to bring out. The run ends once they are said. */
const wanted = process.env.PLANTED_BY;
/** Set there too: on a slow computer the budget says nothing about a fault. */
const hasBudget = !process.env.PLANTED_ANY_TIME;
const slashed = (path) => path.split(sep).join('/');
const found = (pattern) => globSync(pattern, { cwd: root }).map(slashed).sort();
/** test/planted.mjs takes no verdict from a run that says this. */
const told = (child) => { if (child.error?.code === 'ETIMEDOUT') console.log('STOPPED by the limit of time'); };
const end = (faults) => { for (const one of faults) console.log(`FAULT ${one}`); process.exit(1); };
/** Every file below some folders, the hidden ones too, which a glob leaves out. */
const below = (tops) => tops.flatMap((top) => readdirSync(join(root, top), { recursive: true }).map((path) => slashed(join(top, path))));

/** Every file of code has to pass the check, so none may be of a kind or in a place that the check leaves out. */
function typeCheck() {
  const { compilerOptions: options, extends: base } = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8'));
  if (base !== undefined || options.noCheck) end(['tsconfig.json may weaken or switch off the check: it takes no extends and no noCheck']);
  if (options.strict !== true || Object.entries(options).some(([name, on]) => /^(strict|noImplicit|useUnknown)/.test(name) && on === false)) end(['tsconfig.json does not ask for the strict check, all of it']);
  const tsc = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json', '--listFiles', '--pretty', 'false'], { cwd: root, encoding: 'utf8', timeout: RUN_HANGS_MS });
  told(tsc);
  // Without the list that --listFiles adds, whose lines alone begin with a slash.
  if (tsc.status !== 0) end([`the type check failed, and no test ran\n${tsc.stdout.split('\n').filter((line) => !line.startsWith('/')).join('\n')}${tsc.stderr}`]);
  const seen = new Set(tsc.stdout.split('\n').map((path) => slashed(relative(root, path.trim()))));
  const unchecked = below(['src', 'sim', 'test', 'install'].filter((top) => existsSync(join(root, top)))).filter((path) => /\.[cm]?[jt]sx?$/.test(path) && !/^test\/([^/]+\.mjs$|saved-worlds\/)/.test(path) && !seen.has(path));
  if (unchecked.length) end(unchecked.map((path) => `the type check does not look at ${path}; code here is a .ts file that it reads`));
  return seconds(performance.now() - began);
}

/** One process for a group, so that its processor time is all that the tests of it took. */
function run({ files, isOurs }) {
  const runner = isOurs ? [join(root, 'test/runner.mjs'), `${TEST_HANGS_MS}`] : ['--test', '--test-isolation=none', `--test-timeout=${TEST_HANGS_MS}`, `--test-reporter=${new URL('reporter.mjs', import.meta.url)}`];
  const child = spawnSync(process.execPath, [...runner, ...files], { cwd: root, env: { ...process.env, TZ: ZONE }, stdio: ['pipe', 'pipe', 'pipe', ...(wanted ? [3] : [])], encoding: 'utf8', timeout: RUN_HANGS_MS, killSignal: 'SIGKILL', maxBuffer: 1 << 26 });
  told(child);
  const lines = child.stdout.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  // A hook that failed is told as a failure without a kind.
  const events = lines.filter((line) => line?.ok !== undefined);
  // Node counts a file that registers nothing as one passed test under the file's own name.
  const tests = events.filter((one) => one.kind === 'test' && resolve(root, one.name) !== one.file);
  return { code: child.status ?? child.signal, tests, failed: events.filter((one) => !one.ok), left: events.filter((one) => one.left), busy: lines.find((line) => line?.busy !== undefined)?.busy, said: `${lines.flatMap((line) => line?.said ?? []).join('\n')}${child.stderr}` };
}

if (/--test/.test(process.env.NODE_OPTIONS ?? '')) end(['NODE_OPTIONS tells the test runner what to do, and may leave tests out']);
const checked = typeCheck();
const all = GROUPS.flatMap(({ pattern }) => found(pattern));
const groups = GROUPS.map((group) => ({ ...group, files: found(group.pattern).filter((file) => !asked.length || asked.includes(file)) }));
const red = ({ code, failed }) => code !== 0 || failed.length > 0;
const report = ({ name, code, failed, said }) => [`FAILED ${name}, ended with ${code}`, ...failed.map((one) => `FAILED ${one.name}\n  ${one.why ?? ''}`), said].join('\n');
const results = [];
for (const group of groups.filter(({ files }) => files.length)) {
  const result = { ...group, ...run(group) };
  results.push(result);
  if (!red(result)) continue;
  console.log(report(result));
  if (wanted && report(result).includes(wanted)) process.exit(1);
}

// The names stand in no file as they are told, for many are put together.
if (process.env.PLANTED_NAMES) writeFileSync(process.env.PLANTED_NAMES, results.flatMap(({ tests }) => tests.map(({ name }) => name)).join('\n'));
const sum = (of) => results.reduce((so, one) => so + of(one), 0);
console.log(`type check ${checked}`);
console.log(`${sum((one) => one.tests.length)} tests, ${sum((one) => one.failed.length)} failed, ${seconds(performance.now() - began)} on the clock, ${seconds(sum((one) => one.busy ?? 0))} of processor time in the tests`);
console.log(results.map(({ name, tests, busy }) => `${name}: ${tests.length} tests, ${seconds(busy ?? 0)}`).join(' · '));
const behaviour = results.find(({ name }) => name === 'behaviour')?.busy;
const overBudget = hasBudget && behaviour > BUDGET_MS && `the tests of behaviour took ${seconds(behaviour)} of processor time and may take ${seconds(BUDGET_MS)}`;
/** The owner's decision: on GitHub the budget only warns. */
const onlyWarns = process.env.GITHUB_ACTIONS === 'true';
if (overBudget && onlyWarns) console.log(`::warning::${overBudget}`);
const atRoot = readdirSync(root, { withFileTypes: true }).filter((one) => !['node_modules', '.git'].includes(one.name));
const everyTest = [...atRoot.filter((one) => !one.isDirectory()).map((one) => one.name), ...below(atRoot.filter((one) => one.isDirectory()).map((one) => one.name))].filter((path) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path));
const faults = [
  !results.length && 'no test ran',
  ...groups.filter(({ needed, files }) => needed && !asked.length && !files.length).map(({ name }) => `the group ${name} has no test file`),
  ...asked.filter((file) => !all.includes(file)).map((file) => `this run holds no ${file}`),
  ...everyTest.filter((file) => !all.includes(file)).map((file) => `${file} is a test that no group runs`),
  ...results.filter(({ busy }) => busy === undefined).map(({ name }) => `the tests of ${name} ended before they were counted`),
  ...results.filter(({ busy }) => busy !== undefined).flatMap(({ files, tests }) => files.filter((file) => !tests.some((one) => one.file === join(root, file))).map((file) => `${file} holds no test`)),
  ...results.flatMap(({ left }) => left.map(({ name }) => `"${name}" is skipped or still to do, and none may be`)),
  ...below(['test', 'sim']).filter((file) => file.endsWith('.ts') && ONLY.test(readFileSync(join(root, file), 'utf8'))).map((file) => `${file} holds an "only", and it keeps the tests beside it from running`),
  !onlyWarns && overBudget,
].filter(Boolean);
if (faults.length || results.some(red)) end(faults);
