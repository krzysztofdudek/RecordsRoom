import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { toolsOf, type ToolThere } from '../../../../sim/ports/taker/sources/source-tools.ts';
import { ownTool } from '../../../driver/own-tool.ts';
import type { Clock } from '../../../../src/both/time/offers.ts';
import { isOnlyOf } from '../../../../src/taker/sources/domain/offered.ts';
import { toolsIn } from '../../../../src/taker/sources/adapters/source-tools/programs.ts';
import type { Call, SourceTools } from '../../../../src/taker/sources/ports/source-tools.ts';

const MAIL = { at: 3, from: 'halden-account', id: 'mail/1', version: 1, kind: 'mail', words: 'After the audit, \u201ez\u0142oty\u201d.\u2028' };
const NEXT = { ...MAIL, at: 7, id: 'mail/2' };
const items = (from: number, most = 100): Call => ({ call: 'items', after: from, most });
/** `puts` is what a tool does when it is installed or has something new. */
type Side = { tools: SourceTools; puts(name: string, has: Partial<ToolThere>): void; asked(name: string): Call[] };

function contract(side: string, make: () => Side) {
  test(`${side} source-tools: where no tool put down a file there is none, and one that is not there answers nothing`, async () => {
    const { tools } = make();
    assert.deepEqual([await tools.all(), await tools.ask('mail', items(0))], [{ tools: [], unread: 0 }, 'broken']);
  });
  test(`${side} source-tools: each tool is found by its file, an older archive says so, and a file that says nothing is counted`, async () => {
    const { tools, puts } = make();
    puts('teams', {});
    puts('cabinet', { older: true, called: 'Cabinet' });
    puts('half', { torn: true });
    assert.deepEqual(await tools.all(), { tools: [{ name: 'cabinet', older: true, called: 'Cabinet' }, { name: 'teams', older: false }], unread: 1 });
  });
  test(`${side} source-tools: it answers one question after the other, and gives every sign as it stands`, async () => {
    const { tools, puts, asked } = make();
    puts('mail', { items: [MAIL, NEXT], files: { 'mail/1 plan.png': 'abcdef' } });
    await tools.all();
    const file: Call = { call: 'file', from: 'halden-account', id: 'mail/1', version: 1, name: 'plan.png', after: 4 };
    assert.deepEqual([await tools.ask('mail', items(0, 1)), await tools.ask('mail', items(3)), await tools.ask('mail', file)], [
      { series: 'one', items: [MAIL], up_to: 3 }, { series: 'one', items: [NEXT], up_to: 7 }, { bytes: 'ZWY=', size: 6 },
    ]);
    await tools.end();
    assert.deepEqual(asked('mail'), [items(0, 1), items(3), file]);
  });
  test(`${side} source-tools: one that ends without an answer is broken, and answers the next question when it can again`, async () => {
    const { tools, puts } = make();
    puts('mail', { items: [MAIL], says: 'broken' });
    await tools.all();
    const first = await tools.ask('mail', items(0));
    puts('mail', { says: undefined });
    assert.deepEqual([first, await tools.ask('mail', items(0))], ['broken', { series: 'one', items: [MAIL], up_to: 3 }]);
    await tools.end();
  });
  test(`${side} source-tools: after its end it is started again by the next question`, async () => {
    const { tools, puts } = make();
    puts('mail', {});
    await tools.all();
    for (let times = 0; times < 2; times++) {
      assert.deepEqual(await tools.ask('mail', items(0)), { series: 'one', items: [], up_to: 0 });
      await tools.end();
    }
  });
}

contract('simulated', () => {
  const there = new Map<string, ToolThere>();
  return {
    tools: toolsOf(there),
    puts: (name, has) => { there.set(name, { series: 'one', items: [], files: {}, asked: [], ...there.get(name), ...has }); },
    asked: (name) => there.get(name)!.asked,
  };
});

const scratch = mkdtempSync(join(tmpdir(), 'tools-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const TOOL = ownTool(scratch);
let made = 0;
/** Nobody waits for its minute: `passes` says that it is over. */
function clockOfOne() {
  const waits = new Set<() => void>();
  const clock: Clock = { now: () => '2026-12-15T08:30:00.000Z', later: (_, run) => { waits.add(run); return () => { waits.delete(run); }; } };
  return { clock, passes: () => { for (const run of [...waits]) run(); }, waits: () => waits.size };
}
function real(clock = clockOfOne().clock) {
  // A shell would make a file of this name.
  const folder = join(scratch, `${made++} $(touch made); touch made`);
  const has = new Map<string, object>();
  const stateOf = (name: string) => join(folder, `${name}.has`);
  return {
    folder,
    tools: toolsIn(join(folder, 'tools'), clock),
    puts: (name: string, { older, called, torn, ...more }: Partial<ToolThere> & { raw?: string }) => {
      // Whatever the account gives others by itself, nobody else may write these.
      mkdirSync(join(folder, 'tools'), { recursive: true, mode: 0o755 });
      has.set(name, { series: 'one', items: [], files: {}, ...has.get(name), ...more });
      writeFileSync(stateOf(name), JSON.stringify(has.get(name)), { mode: 0o644 });
      const start = [process.execPath, TOOL, stateOf(name)];
      writeFileSync(join(folder, 'tools', `${name}.json`), torn ? '{ "tool": "half' : JSON.stringify({ tool: called ?? name, start, ...older ? { older } : {} }), { mode: 0o644 });
    },
    asked: (name: string) => existsSync(`${stateOf(name)}.asked`) ? readFileSync(`${stateOf(name)}.asked`, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Call) : [],
  };
}
contract('real', () => real());

test('real source-tools: a file that somebody else may have written starts nothing, and neither does one behind a link', async () => {
  const { tools, folder, puts } = real();
  const own = join(folder, 'tools');
  for (const name of ['ours', 'group', 'others']) puts(name, {});
  chmodSync(join(own, 'ours.json'), 0o644);
  chmodSync(join(own, 'group.json'), 0o664);
  chmodSync(join(own, 'others.json'), 0o646);
  symlinkSync(join(own, 'ours.json'), join(own, 'link.json'));
  assert.deepEqual(await tools.all(), { tools: [{ name: 'ours', older: false }], unread: 3 });
  assert.equal(await tools.ask('group', items(0)), 'broken');
  chmodSync(own, 0o777);
  assert.deepEqual(await tools.all(), { tools: [], unread: 1 });
  assert.deepEqual([{ uid: 7, mode: 0o100600 }, { uid: 0, mode: 0o100600 }, { uid: 7, mode: 0o100620 }].map((one) => isOnlyOf(7, one)), [true, false, false]);
});
test('real source-tools: a program or a script that somebody else may have written is not started, and those of the system are', async () => {
  const { tools, folder, puts } = real();
  puts('ours', {});
  const put = (name: string, ...start: string[]) => writeFileSync(join(folder, 'tools', `${name}.json`), JSON.stringify({ tool: name, start }), { mode: 0o644 });
  for (const [name, mode] of [['safe', 0o755], ['group', 0o775], ['others', 0o757]] as const) {
    const path = join(folder, name);
    writeFileSync(path, '#!/bin/sh\n');
    chmodSync(path, mode);
    put(name, path);
    put(`${name} script`, '/bin/sh', path);
  }
  symlinkSync(join(folder, 'others'), join(folder, 'link'));
  put('link', join(folder, 'link'));
  assert.deepEqual(await tools.all(), { tools: ['ours', 'safe script', 'safe'].map((name) => ({ name, older: false })), unread: 5 });
  assert.equal(await tools.ask('others', items(0)), 'broken');
});
test('real source-tools: a tool is started without a shell, and with what stands in its file alone, whatever was offered and asked', async () => {
  const { tools, folder, puts } = real();
  puts('mail', { items: [{ ...MAIL, id: '--from a row' }], files: { '--from a row --name': 'abc' } });
  await tools.all();
  for (let times = 0; times < 2; times++) {
    await tools.ask('mail', items(0));
    await tools.ask('mail', { call: 'file', from: '--from', id: '--from a row', version: 1, name: '--name', after: 0 });
    await tools.end();
  }
  const has = join(folder, 'mail.has');
  assert.deepEqual([readFileSync(`${has}.started`, 'utf8').trim().split('\n').map((one) => JSON.parse(one)), existsSync('made')], [[[has], [has]], false]);
});

test('real source-tools: of the environment a tool gets the home of the person and the programs of the system, and nothing else that the taker has', async () => {
  const { tools, folder, puts } = real();
  puts('mail', {});
  await tools.all();
  process.env.RECORDS_ROOM_OF_THE_TAKER = 'nobody else hears it';
  await tools.ask('mail', items(0)).finally(() => { delete process.env.RECORDS_ROOM_OF_THE_TAKER; });
  await tools.end();
  const { __CF_USER_TEXT_ENCODING: _, ...given } = JSON.parse(readFileSync(join(folder, 'mail.has.given'), 'utf8')) as Record<string, string>;
  assert.deepEqual(given, { HOME: homedir(), PATH: '/usr/local/bin:/usr/bin:/bin' });
});
test('real source-tools: only a file that names a program by its whole way is one, and what cannot be started is broken', async () => {
  const { tools, folder, puts } = real();
  puts('mail', {});
  const put = (name: string, said: unknown) => writeFileSync(join(folder, 'tools', name), JSON.stringify(said), { mode: 0o644 });
  put('no way.json', { tool: 'one', start: ['node', 'one.ts'] });
  put('no start.json', { tool: 'one' });
  put('no words.json', { tool: 'one', start: ['/bin/sh', 7] });
  put('notes.txt', { tool: 'one', start: ['/bin/sh'] });
  mkdirSync(join(folder, 'tools', 'folder.json'));
  put('nowhere.json', { tool: 'one', start: [join(folder, 'nothing here')] });
  assert.deepEqual(await tools.all(), { tools: [{ name: 'mail', older: false }, { name: 'nowhere', older: false }], unread: 4 });
  assert.equal(await tools.ask('nowhere', items(0)), 'broken');
});
test('real source-tools: two lines for one question, and words that are no JSON, are no answer', async () => {
  const { tools, puts } = real();
  puts('mail', {});
  await tools.all();
  const said = [];
  for (const raw of ['{}\n{}\n', 'started\n']) {
    puts('mail', { raw });
    said.push(await tools.ask('mail', items(0)));
  }
  assert.deepEqual(said, ['broken', 'broken']);
});
test('real source-tools: one that says nothing for a minute is ended, and nothing goes on waiting for one that answered', async () => {
  const time = clockOfOne();
  const { tools, puts } = real(time.clock);
  puts('mail', { raw: '' });
  await tools.all();
  const asked = tools.ask('mail', items(0));
  assert.equal(time.waits(), 1);
  time.passes();
  assert.equal(await asked, 'broken');
  puts('mail', { raw: undefined });
  assert.deepEqual([await tools.ask('mail', items(0)), time.waits()], [{ series: 'one', items: [], up_to: 0 }, 0]);
  await tools.end();
});
