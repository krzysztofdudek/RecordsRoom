// Runs the tests of behaviour one after the other in this process, and tells test/run.mjs what test/reporter.mjs tells of
// the other groups, in the same lines.
//   node test/runner.mjs <milliseconds after which a test hangs> <test file>…
// The runner of Node follows every promise from its birth to its end, and these tests make millions of them. The files
// import `node:test` all the same, so that the type check reads them as it reads the others: here that name leads to this
// file. It takes a name and a body. Whatever else a test asks of Node's runner turns the run red.
import { writeSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspect } from 'node:util';

const [hangsAfter, ...files] = process.argv.slice(2);
const wanted = process.env.PLANTED_BY;
/** What keeps a test from running, or turns its failure into a success. */
const LEFT = ['skip', 'todo', 'only', 'expectFailure'];
const lines = [];
const tests = [];
const hooks = [];
/** What runs now, or ran last: a file that is read, a test or a hook. */
let running;
let isOver = false;
let wasCut = false;

const whyOf = (error) => (typeof error?.stack === 'string' ? error.stack : inspect(error));
function tell({ name, file, kind, left = false }, errors = [], isCut = false) {
  const why = errors.map(whyOf).join('\n');
  lines.push(JSON.stringify({ ok: !errors.length, name, file, kind, left, ...errors.length ? { why } : {} }));
  // A test that was cut may only be slow. The whole run judges it.
  if (wanted && errors.length && !isCut && `FAILED ${name}\n  ${why}`.includes(wanted)) writeSync(3, 'caught\n');
}

async function attempt(one, does) {
  const errors = [];
  let limit;
  let isCut = false;
  const cut = new Promise((_, fail) => {
    one.cut = (why) => { isCut = wasCut = true; fail(new Error(why)); };
    limit = setTimeout(() => one.cut(`it hangs: it had not ended after ${hangsAfter} ms`), Number(hangsAfter));
    // When nothing else is left to do, nothing can end the test any more, and `beforeExit` says so at once.
    limit.unref();
  });
  one.errors = errors;
  running = one;
  try { await Promise.race([(async () => does())(), cut]); } catch (error) { errors.push(error); }
  clearTimeout(limit);
  // Node tells of a rejected promise that nobody awaited before it comes to this.
  await new Promise((done) => { setImmediate(done); });
  one.errors = undefined;
  if (one.kind !== 'file' || errors.length) tell(one, errors, isCut);
}

/** An error that nobody awaited belongs to what runs now. When that has ended, it is told on its own. */
const stray = (error) => {
  if (running?.errors) running.errors.push(error);
  else tell({ ...running, kind: 'stray', left: false }, [error]);
};
process.on('uncaughtException', stray);
process.on('unhandledRejection', stray);

function add(left, name, ...more) {
  const body = more.pop();
  const options = more.pop() ?? (typeof body === 'object' ? body : {});
  const one = { name: String(name), file: running?.file, kind: 'test', left: left || LEFT.some((what) => options[what]) };
  const refuse = (why) => tell(one, [new Error(why)]);
  if (running?.kind !== 'file' || !running.errors) return refuse('it was registered after its file had been read');
  if (one.left) return tell(one);
  const unknown = Object.keys(options).filter((what) => !LEFT.includes(what));
  if (unknown.length) return refuse(`this runner knows no option ${unknown.join(', ')}`);
  if (typeof body !== 'function') return refuse('it has no body');
  if (body.length) return refuse('its body asks for the context of a test, and this runner has none');
  tests.push({ ...one, body });
}
export const test = Object.assign((...given) => add(false, ...given), Object.fromEntries(LEFT.map((what) => [what, (...given) => add(true, ...given)])));
export default test;
/** It has no groups. The name is here so that a group left out is told as any test left out. */
export const describe = Object.assign((name) => add(false, name, { group: true }), Object.fromEntries(LEFT.map((what) => [what, (name) => add(true, name)])));
export const after = (body) => { hooks.push({ name: 'after', file: running?.file, kind: 'hook', body }); };

registerHooks({ resolve: (name, from, next) => (name === 'node:test' ? { url: import.meta.url, shortCircuit: true } : next(name, from)) });

async function all() {
  for (const file of files.map((path) => resolve(path))) await attempt({ name: file, file, kind: 'file' }, () => import(pathToFileURL(file).href));
  for (const some of [tests, hooks]) for (let one = some.shift(); one; one = some.shift()) await attempt(one, one.body);
  isOver = true;
  // What was cut may go on for ever, and the process with it.
  if (wasCut) tellAll(() => process.exit());
}

let isTold = false;
/** All at once and after a line end, so that nothing a test does to stdout can take one line and leave the others. */
function tellAll(then) {
  if (isTold) return;
  isTold = true;
  const { user, system } = process.cpuUsage();
  if (lines.some((line) => !JSON.parse(line).ok)) process.exitCode = 1;
  process.stdout.write(`\n${[...lines, JSON.stringify({ busy: (user + system) / 1000 })].join('\n')}\n`, then);
}
// Only when nothing is left to do, so that a late error is told too.
process.on('beforeExit', () => {
  if (isOver) tellAll();
  else running.cut('it hangs: nothing is left to do that could end it');
});
// Nothing may await this in the module itself: the files import it, and would wait for each other.
void all();
