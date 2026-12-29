import assert from 'node:assert/strict';
import childProcess, { type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { helpersOf, type Start } from '../../../../sim/ports/both/line/helper-lines.ts';
import { mayRead } from '../../../../src/both/areas/offers.ts';
import type { Log } from '../../../../src/both/faults/ports/log.ts';
import { pipes } from '../../../../src/both/line/adapters/helper-lines/pipes.ts';
import { ENDED, type Told } from '../../../../src/both/line/domain/lines.ts';
import type { Helper, HelperLines } from '../../../../src/both/line/ports/helper-lines.ts';

const card = (name: string) => ({ name, read_by: ['kestrel'], agents_on: ['kestrel'], sources: [] });
const TOLD: Told = { cards: [card('Halden'), card('Studio')], unread: [], unknown: [], computers: [{ name: 'kestrel', key: 'the key of kestrel' }], heard: {}, isSetUp: true };
const leave = (area: string) => mayRead(TOLD.cards, 'kestrel', area)!;
/** A helper answers how many lines this start of it has had, for which area, and the text of the line. The line says how it fails. */
const askAgain = async (helper: Helper) => { const said = await helper.ask({}); return said === ENDED ? helper.ask({}) : said; };
type Side = (log: Log, broken?: boolean) => HelperLines;

/** A test that fails must not leave its programs running. */
const opened: HelperLines[] = [];
after(() => {
  for (const helpers of opened) for (const one of [helpers.writer, helpers.lists, helpers.reader(leave('Halden')), helpers.reader(leave('Studio'))]) one.end();
});

function contract(side: string, open: Side) {
  const make: Side = (...given) => {
    const helpers = open(...given);
    opened.push(helpers);
    return helpers;
  };
  const lines: string[] = [];
  const log: Log = { say: (line) => { lines.push(line); } };

  test(`${side} helper-lines: hears the writer at each start, and says ended when it dies before its answer`, async () => {
    const helpers = make(log);
    const heard: Told[] = [];
    await helpers.told((said) => { heard.push(said); });
    await helpers.writer.spoken();
    assert.deepEqual([heard, await helpers.writer.ask({ die: 'before' })], [[TOLD], ENDED]);
    assert.deepEqual([await helpers.writer.ask({}), heard], [{ n: 1 }, [TOLD, TOLD]]);
    helpers.writer.end();
  });
  test(`${side} helper-lines: a helper that dies after its answer is started again`, async () => {
    const helpers = make(log);
    await helpers.told(() => {});
    assert.deepEqual(await helpers.writer.ask({ die: 'after' }), { n: 1 });
    assert.deepEqual(await askAgain(helpers.writer), { n: 1 });
    helpers.writer.end();
  });
  test(`${side} helper-lines: the program of the lists is one for all areas, and starts again after an end`, async () => {
    const { lists } = make(log);
    assert.deepEqual([await lists.ask({}), await lists.ask({})], [{ n: 1 }, { n: 2 }]);
    lists.end();
    assert.deepEqual(await lists.ask({}), { n: 1 });
    lists.end();
  });
  for (const die of ['done', 'garbled', 'long', 'mute']) {
    test(`${side} helper-lines: a helper that fails as "${die}" is ended, and the next call starts another`, async () => {
      const reader = make(log).reader(leave('Halden'));
      assert.equal(await reader.ask({ die }), ENDED);
      assert.deepEqual(await reader.ask({}), { n: 1, area: 'Halden' });
      reader.end();
    });
  }
  test(`${side} helper-lines: an answer that nobody waits for ends the helper`, async () => {
    const reader = make(log).reader(leave('Halden'));
    assert.deepEqual(await reader.ask({ die: 'stray' }), { n: 1, area: 'Halden' });
    assert.deepEqual(await askAgain(reader), { n: 1, area: 'Halden' });
    reader.end();
  });
  test(`${side} helper-lines: half a line is no answer, and what follows it ends the helper`, async () => {
    const reader = make(log).reader(leave('Halden'));
    assert.deepEqual(await Promise.all([reader.ask({ die: 'half' }), reader.ask({})]), [ENDED, ENDED]);
    reader.end();
  });
  test(`${side} helper-lines: a text with the signs that break lines elsewhere comes to its own asker`, async () => {
    const reader = make(log).reader(leave('Halden'));
    const text = 'one\u2028two\u2029three';
    assert.deepEqual(await Promise.all([reader.ask({ text }), reader.ask({})]), [{ n: 1, area: 'Halden', text }, { n: 2, area: 'Halden' }]);
    reader.end();
  });
  test(`${side} helper-lines: a question that cannot be written fails, a missing one is answered, and each asker keeps its own answer`, async () => {
    const reader = make(log).reader(leave('Halden'));
    await assert.rejects(reader.ask({ text: 1n }), TypeError);
    assert.deepEqual(await Promise.all([reader.ask(undefined), reader.ask({ text: 'audit' })]), [{ n: 1, area: 'Halden' }, { n: 2, area: 'Halden', text: 'audit' }]);
    reader.end();
  });
  test(`${side} helper-lines: a program does not take a line that is too long`, async () => {
    const reader = make(log).reader(leave('Halden'));
    assert.equal(await reader.ask({ text: 'x'.repeat(65 * 1024 * 1024) }), ENDED);
    assert.deepEqual(await reader.ask({}), { n: 1, area: 'Halden' });
    reader.end();
  });
  test(`${side} helper-lines: each area has its own reader, and one that was ended starts anew`, async () => {
    const helpers = make(log);
    const [halden, studio] = [helpers.reader(leave('Halden')), helpers.reader(leave('Studio'))];
    assert.deepEqual([await halden.ask({}), await studio.ask({}), await helpers.reader(leave('Halden')).ask({})], [{ n: 1, area: 'Halden' }, { n: 1, area: 'Studio' }, { n: 2, area: 'Halden' }]);
    halden.end();
    assert.deepEqual([await halden.ask({}), await studio.ask({})], [{ n: 1, area: 'Halden' }, { n: 2, area: 'Studio' }]);
    halden.end();
    studio.end();
  });
  test(`${side} helper-lines: whoever waits for a program that is ended hears ended`, async () => {
    const reader = make(log).reader(leave('Halden'));
    await reader.ask({});
    const asked = reader.ask({});
    reader.end();
    assert.equal(await asked, ENDED);
  });
  test(`${side} helper-lines: a program that cannot be started answers ended, and the writer says so of its telling`, async () => {
    lines.length = 0;
    const helpers = make(log, true);
    let heard: unknown = 'nothing heard';
    void helpers.told(() => {}).then((end) => { heard = end; });
    // A reader that cannot be started either ends after the writer has, and by then the telling has to have heard.
    assert.equal(await helpers.writer.ask({}), ENDED);
    assert.equal(await helpers.reader(leave('Halden')).ask({}), ENDED);
    assert.equal(heard, ENDED);
    assert.deepEqual(lines, ['a helper ended', 'a helper ended']);
  });
  test(`${side} helper-lines: a line of a helper's log comes into the store's, and nothing else it writes`, async () => {
    lines.length = 0;
    const reader = make(log).reader(leave('Halden'));
    await reader.ask({ die: 'noisy' });
    assert.equal(await reader.ask({ die: 'before' }), ENDED);
    assert.deepEqual(lines, ['a call failed', 'a helper ended']);
  });
  test(`${side} helper-lines: a line for the log that is not on the list ends the helper`, async () => {
    lines.length = 0;
    const reader = make(log).reader(leave('Halden'));
    assert.equal(await reader.ask({ die: 'misnamed' }), ENDED);
    assert.deepEqual(lines, ['a helper ended']);
  });
}

const counting = (area?: string): Start => async (say) => {
  let n = 0;
  return async (line) => {
    const { n: number, ask } = JSON.parse(line);
    const { die, text } = ask ?? {};
    if (die === 'noisy') say(`${JSON.stringify({ log: 'a call failed' })}\n`);
    if (die === 'misnamed') say(`${JSON.stringify({ log: 'choked on an audit' })}\n`);
    return `${JSON.stringify({ n: number, answer: { n: ++n, area, text } })}\n`;
  };
};
contract('simulated', (log, broken) => {
  const fails: Start = async () => ENDED;
  const writer: Start = async (say) => { say(`${JSON.stringify({ told: TOLD })}\n`); return counting()(say); };
  return helpersOf(broken ? { writer: fails, lists: fails, reader: () => fails } : { writer, lists: counting(), reader: counting }, { fate: (_name, line) => JSON.parse(line).ask?.die, log, life: [] });
});

const folder = mkdtempSync(join(tmpdir(), 'helpers-'));
after(() => rmSync(folder, { recursive: true, force: true }));
/** The store's end of the line alone: the programs here are stand-ins that speak it, and read lines as `readline` does. */
const helper = (first: string) => `import { closeSync } from 'node:fs';
import { createInterface } from 'node:readline';
const put = (text, then) => process.stdout.write(text, then);
${first}
// After what a helper may not say comes a good answer: a store that passes it over shows that at once. One read of a
// pipe holds 64 KiB at most, so what stands behind this many blanks comes in a later one.
const later = ' '.repeat(1 << 17);
let halved = '';
let n = 0;
for await (const line of createInterface({ input: process.stdin })) {
  if (line.length > 64 * 1024 * 1024) put(JSON.stringify({ log: 'a call failed' }) + '\\n', () => process.exit(1));
  const { n: number, ask } = JSON.parse(line);
  const { die, text } = ask ?? {};
  const answer = JSON.stringify({ n: number, answer: { n: ++n, area: process.env.AREA, text } }) + '\\n';
  if (die === 'before' || die === 'done') process.exit(1);
  else if (die === 'after') put(answer, () => process.exit(0));
  else if (die === 'half') put((halved = answer).slice(0, 9));
  else if (die === 'garbled') put('no JSON\\n' + later + answer);
  else if (die === 'long') put(' '.repeat(64 * 1024 * 1024 + 1) + answer);
  else if (die === 'mute') closeSync(1);
  else if (die === 'stray') put(answer + answer);
  else if (die === 'misnamed') put(JSON.stringify({ log: 'choked on an audit' }) + '\\n' + later + answer);
  else {
    if (die === 'noisy') {
      process.stderr.write('choked on an audit\\n');
      put(JSON.stringify({ log: 'a call failed' }) + '\\n');
    }
    put(halved ? answer + later + halved + answer : answer);
  }
}`;
writeFileSync(join(folder, 'writer.ts'), helper(`put(JSON.stringify(${JSON.stringify({ told: TOLD })}) + '\\n');`));
for (const name of ['reader', 'lists']) writeFileSync(join(folder, `${name}.ts`), helper(''));
contract('real', (log, broken) => pipes(folder, folder, log, broken ? join(folder, 'no Node') : undefined));

test('real helper-lines: the next program starts only once the old one is gone', async (t) => {
  const spawn = childProcess.spawn;
  const programs: ChildProcess[] = [];
  const stillThere: boolean[] = [];
  t.mock.method(childProcess, 'spawn', (...given: Parameters<typeof spawn>) => {
    stillThere.push(programs.some((one) => one.exitCode === null && one.signalCode === null));
    const program = spawn(...given);
    programs.push(program);
    return program;
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  const { writer } = pipes(folder, folder, { say: () => {} });
  await writer.ask({});
  writer.end();
  await writer.ask({});
  writer.end();
  assert.deepEqual(stillThere, [false, false]);
});

test('real helper-lines: a program that was ended before it could start is not started', async (t) => {
  const spawn = childProcess.spawn;
  const programs: ChildProcess[] = [];
  t.mock.method(childProcess, 'spawn', (...given: Parameters<typeof spawn>) => {
    const program = spawn(...given);
    programs.push(program);
    return program;
  });
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
    for (const program of programs) program.kill('SIGKILL');
  });
  const { writer } = pipes(folder, folder, { say: () => {} });
  const first = writer.ask({});
  writer.end();
  await writer.ask({});
  assert.deepEqual([await first, programs.length], ['ended', 1]);
});
