import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after } from 'node:test';

const PLUGIN = resolve('plugin');
const NO_ANSWER = 'This computer has an archive, Records Room, but its command gives no answer. Ask the person, and tell them: records check\n';
const LATE = 'This computer has an archive, Records Room. Its command did not answer in time, which happens on a busy computer. Before you need it, type: records check\n';
const scratch = mkdtempSync(join(tmpdir(), 'hello-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let homes = 0;

const program = (path: string, body: string) => {
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
};
/** A home with a stand-in for `records`, and with the store's key when the computer belongs to an archive. */
function home({ records, belongs = true, onPath = true, keeps = '.oma/records-room/data' }: { records?: string; belongs?: boolean; onPath?: boolean; keeps?: string }) {
  const folder = join(scratch, `${++homes}`);
  const [bin, local, own] = [join(folder, 'bin'), join(folder, '.local/bin'), join(folder, keeps)];
  for (const one of [bin, local, own]) mkdirSync(one, { recursive: true });
  if (records !== undefined) program(join(onPath ? bin : local, 'records'), records);
  if (belongs) writeFileSync(join(own, 'store.pem'), 'a key');
  return { folder, bin };
}

/** Runs the command of a hook file, as its agent program does. */
function hears({ folder, bin }: ReturnType<typeof home>, hooks = 'hooks/claude.json') {
  const [, command = ''] = /"(?:command|bash)": ("(?:[^"\\]|\\.)*")/.exec(readFileSync(join(PLUGIN, hooks), 'utf8')) ?? [];
  return new Promise<{ code: unknown; said: string }>((done) => {
    execFile('sh', ['-c', JSON.parse(command) as string], { env: { HOME: folder, PATH: `${bin}:/usr/bin:/bin`, PLUGIN_ROOT: PLUGIN, CLAUDE_PLUGIN_ROOT: PLUGIN } }, (error, said) => done({ code: error?.code ?? 0, said }));
  });
}

const SAYS = `[ "$1" = hello ] && printf 'A "first" line.\\nA second one.\\n'`;

test('each agent program hears what records says, from PATH or from the folder of the person, and Copilot as JSON', async () => {
  const there = home({ records: SAYS });
  const plain = { code: 0, said: 'A "first" line.\nA second one.\n' };
  assert.deepEqual([await hears(there), await hears(home({ records: SAYS, onPath: false }))], [plain, plain]);
  assert.deepEqual(JSON.parse((await hears(there, 'hooks/copilot.json')).said), { additionalContext: plain.said });
});

test('it says nothing when records says nothing, and on a computer without an archive whatever records does', async () => {
  const nothing = { code: 0, said: '' };
  const all = [home({ records: 'exit 0' }), home({ records: 'echo half; exit 1', belongs: false }), home({ belongs: false })];
  assert.deepEqual(await Promise.all(all.map((one) => hears(one))), [nothing, nothing, nothing]);
});

test('a records that is missing or fails gets the sentence for that', async () => {
  const all = [home({}), home({ records: 'echo half; exit 1' }), home({ keeps: '.local/share/records-room' })];
  assert.deepEqual(await Promise.all(all.map((one) => hears(one))), all.map(() => ({ code: 0, said: NO_ANSWER })));
});

test('a records that stands still is ended after five seconds, and the agent is sent to look itself', async () => {
  // It reads from a pipe that nobody writes, and the `sleep` beside it ends at once and notes how long was asked for.
  const still = home({ records: 'mkfifo "$HOME/never" && exec cat "$HOME/never"' });
  program(join(still.bin, 'sleep'), 'echo "$1" > "$HOME/waited"');
  assert.deepEqual(await hears(still), { code: 0, said: LATE });
  assert.equal(existsSync(join(still.folder, 'waited')) && readFileSync(join(still.folder, 'waited'), 'utf8'), '5\n');
  // The agent's program waits longer than the start does.
  for (const [hooks, limit] of [['hooks/claude.json', /"timeout": (\d+)/], ['hooks/copilot.json', /"timeoutSec": (\d+)/]] as const) assert.ok(Number(limit.exec(readFileSync(join(PLUGIN, hooks), 'utf8'))?.[1]) > 5, hooks);
});
