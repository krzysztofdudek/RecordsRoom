import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';

type Told = { ok: boolean; name: string; kind: string; left: boolean; why?: string };
const RUNNER = join(import.meta.dirname, '../runner.mjs');
const folder = mkdtempSync(join(tmpdir(), 'runner-'));
after(() => { rmSync(folder, { recursive: true, force: true }); });

/** Runs invented test files in one process of test/runner.mjs, and gives what test/run.mjs would read. */
function run(files: Record<string, string>, hangsAfter = 20_000) {
  const paths = Object.entries(files).map(([name, text]) => {
    const path = join(folder, `${name}.mjs`);
    writeFileSync(path, `import assert from 'node:assert/strict';\n${text}`);
    return path;
  });
  const { status, stdout } = spawnSync(process.execPath, [RUNNER, `${hangsAfter}`, ...paths], { encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL', env: { ...process.env, PLANTED_BY: '' } });
  const lines = stdout.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line) as Told | { busy: number });
  const told = lines.filter((line) => 'ok' in line);
  const why = (name: string) => told.filter((one) => one.name === name && !one.ok).map((one) => one.why).join('\n');
  return { status, told, why, isCounted: lines.some((line) => 'busy' in line) };
}

const FROM = "import test, { after, describe } from 'node:test';\n";

test('tests that pass are told by their names, and the run is green', () => {
  const { status, told, isCounted } = run({ green: `${FROM}test('one', () => {});\ntest('two', async () => { await null; });` });
  assert.deepEqual([status, isCounted, told.map(({ ok, name, kind, left }) => [ok, name, kind, left])], [0, true, [[true, 'one', 'test', false], [true, 'two', 'test', false]]]);
});

test('whatever goes wrong in a test or its file turns the run red under its name, and the tests beside it still run', () => {
  const { status, told, why, isCounted } = run({
    differs: `${FROM}test('differs', () => assert.deepEqual(['one'], ['two']));`,
    rejects: `${FROM}test('rejects', () => { void Promise.reject(new Error('nobody waits')); });`,
    throws: `${FROM}throw new Error('while it is read');`,
    lacks: "import { suite } from 'node:test';\nsuite('a group', () => {});",
    context: `${FROM}test('asks for its context', (t) => { t.skip(); });`,
    option: `${FROM}test('has an option', { timeout: 5 }, () => {});`,
    empty: `${FROM}test('has no body');`,
    group: `${FROM}describe('is a group', () => {});`,
    late: `${FROM}test('outer', () => { test('comes late', () => {}); });`,
    half: `${FROM}test('writes half a line', () => { process.stdout.write('half a line'); assert.fail('no'); });`,
    hook: `${FROM}after(() => { throw new Error('after all'); });`,
    green: `${FROM}test('beside them', () => {});`,
  });
  assert.deepEqual([status, isCounted], [1, true]);
  const file = (name: string) => join(folder, `${name}.mjs`);
  for (const [name, words] of [
    ['differs', "+   'one'\n-   'two'"], ['rejects', 'nobody waits'], [file('throws'), 'while it is read'], [file('lacks'), 'does not provide an export'],
    ['asks for its context', 'this runner has none'], ['has an option', 'knows no option timeout'], ['has no body', 'it has no body'], ['is a group', 'knows no option group'],
    ['comes late', 'after its file had been read'], ['writes half a line', 'no'], ['after', 'after all'],
  ] as const) assert.ok(why(name).includes(words), `${name}: ${why(name)}`);
  assert.deepEqual(told.filter(({ ok }) => ok).map(({ name }) => name), ['outer', 'beside them']);
});

test('a test or a group that is left out is told as left', () => {
  const { told } = run({ left: `${FROM}test('skipped', { skip: true }, () => {});\ntest.todo('to do');\ntest('expected', { expectFailure: true }, () => assert.fail('no'));\ndescribe.skip('group', () => {});` });
  assert.deepEqual(told.map(({ name, left }) => [name, left]), [['skipped', true], ['to do', true], ['expected', true], ['group', true]]);
});

test('a test that hangs is ended and named, whether something still goes on in it or not, and the next one runs', () => {
  const { status, told, why } = run({ hangs: `${FROM}test('nothing left', async () => { await new Promise(() => {}); });\ntest('for ever', async () => { const on = () => setImmediate(on); on(); await new Promise(() => {}); });\ntest('next', () => {});` }, 100);
  assert.deepEqual([status, told.map(({ ok, name }) => [ok, name])], [1, [[false, 'nothing left'], [false, 'for ever'], [true, 'next']]]);
  assert.match(why('nothing left'), /nothing is left to do/);
  assert.match(why('for ever'), /had not ended after 100 ms/);
});

test('an error after the last test is told under its name, and a failure also when the process ends as if all were well', () => {
  const { why } = run({ ends: `${FROM}process.on('exit', () => { process.exitCode = 0; });\ntest('fails', () => assert.fail('no'));\ntest('leaves an error', () => { let left = 5; const on = () => { if (left--) setImmediate(on); else assert.fail('late'); }; on(); });` });
  assert.match(why('fails'), /no/);
  assert.match(why('leaves an error'), /late/);
});

test('a run that ends early, or cannot say how it went, is not counted', () => {
  assert.equal(run({ early: `${FROM}test('a', () => {});\nprocess.exit(0);` }).isCounted, false);
  assert.equal(run({ silent: `${FROM}process.stdout.write = () => true;\ntest('a', () => assert.fail('no'));` }).isCounted, false);
});
