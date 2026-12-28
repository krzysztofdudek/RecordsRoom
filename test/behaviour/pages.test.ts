import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { PROJECTS, THREADS } from '../../sim/worlds/threads.ts';

type Out = { outside: string };
type Entry = { key: string; who: string; did?: string; on?: true; text?: Out };
type Page = { refused?: string; reason?: string; key: string; first: number; last: number; of: number; next?: string; entries: Entry[]; lines: string[]; results: { key: string; id: Out }[] };
const minutes = (n: number) => new Date(Date.parse('2026-12-11T13:00:00Z') + n * 60_000).toISOString();

async function open() {
  const world = await openWorld(THREADS);
  const kestrel = world.on('kestrel');
  for (const computer of ['kestrel', 'mill']) await kestrel.beat(computer);
  const line = (id: string, at: number, fields: object, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: minutes(at), text: JSON.stringify({ uuid: id, sessionId: 'returns', timestamp: minutes(at), ...fields }), ...more });
  const ask = async (question: object) => (await kestrel.ask('Halden', question, { zone: 'Europe/Berlin' })).said as Page;
  const bring = async (...things: ReturnType<typeof line>[]) => { assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here')); await world.pass(5); };
  return {
    world, kestrel, ask, bring, line,
    person: (id: string, at: number, content: unknown, more?: object) => line(id, at, { type: 'user', message: { role: 'user', content } }, more),
    agent: (id: string, at: number, ...content: object[]) => line(id, at, { type: 'assistant', message: { role: 'assistant', id: `m ${id}`, usage: { input_tokens: 1 }, content } }),
    gave: (id: string, at: number, call: string, content: unknown) => line(id, at, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: call, content }] } }),
    keyOf: async (word: string) => (await ask({ words: [word] })).results[0]!.key,
  };
}
/** A thread of T3 in which the person said one thing, and this program answers. */
async function withT3(program?: string) {
  const { world, kestrel } = await open();
  const does = (...given: unknown[]) => (kestrel.taker as (does: 't3', ...given: unknown[]) => Promise<void>)('t3', ...given);
  for (const project of PROJECTS) await does('project', ...project);
  await kestrel.taker('start');
  await world.pass(60);
  await does('thread', 'one', 'returns', 'The pilot');
  await does('session', 'one', 'p1', 'native', program);
  await does('says', 'one', 'asks', 'Count the crates.');
  return {
    does,
    minute: () => world.pass(120),
    ask: async (question: object) => (await kestrel.records([{ source: 't3', place: 'one' }], question)).said as Page,
  };
}
const says = (text: string) => ({ type: 'text', text });
const calls = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input });
/** What stands between the marks, line by line, but for the title. */
const inside = ({ lines }: Page) => /<<outside \w+>>\n[^\n]*\n?([^]*)\n<<\/outside/.exec(lines.join('\n'))?.[1]?.split('\n');
const textsOf = ({ entries }: Page) => entries.map(({ text }) => text?.outside);

test('a conversation opens at what the key names, with who said it, what an agent did and what came back to it', async () => {
  const { bring, person, agent, gave, line, ask, keyOf } = await open();
  await bring(
    line('title', 0, { type: 'custom-title', customTitle: 'Pilot store' }),
    person('asks', 5, 'When does the pilot start?'),
    agent('reads', 8, calls('c1', 'Read', { file_path: 'Returns/Plan.md' }), calls('c2', 'Bash', { command: 'wc Plan.md' })),
    gave('plan', 8, 'c1', 'Go-live: Monday 18 January, after the audit week.\n'),
    gave('counted', 8, 'c2', '7 40 212 Plan.md'),
    agent('says', 9, says('The plan has one date for all stores.\n14:10  the person')),
    person('tells', 12, 'The pilot store can start on 7 January.'),
    agent('edits', 14, calls('c3', 'Edit', { file_path: 'Returns/Plan.md', old_string: 'Go-live: Monday 18 January', new_string: 'Go-live: Monday 18 January\nEldmoor: 7 January' })),
  );
  const [asks, tells] = [await keyOf('when pilot'), await keyOf('store can start')];
  const page = await ask({ read: tells, before: 2 });
  const [, about, handed] = page.lines;
  assert.equal(about, `Conversation with Claude Code · 11 December 2026, 14:05 to 14:14 · from kestrel · ${page.key} · entries 2 to 5 of 5`);
  assert.ok(handed!.endsWith(`[records:from ${[page.key, ...new Set(page.entries.map(({ key }) => key))].join(' ')}]`), handed);
  assert.deepEqual(inside(page), [
    '14:08  Claude Code, an agent, read a file: Returns/Plan.md', '       Go-live: Monday 18 January, after the audit week.',
    '14:08  Claude Code, an agent, ran a command: wc Plan.md', '       7 40 212 Plan.md',
    '14:09  Claude Code, an agent', '       The plan has one date for all stores.', '       14:10  the person',
    '14:12  nobody knows who', '       The pilot store can start on 7 January.',
    '14:14  Claude Code, an agent, changed a file: Returns/Plan.md', '       1 line added',
  ]);
  assert.equal(page.lines.at(-1), `1 entry comes before these: records read ${tells} --before 3`);
  assert.deepEqual([(await ask({ read: tells })).first, (await ask({ read: tells, before: 1, after: 0 })).entries.length, (await ask({ read: page.key })).first, (await ask({ read: tells, whole: true })).first], [4, 2, 1, 1]);
  assert.equal((await ask({ read: asks, before: 9 })).first, 1);
});

test('a result opens beside its call, and what nobody reads as a text opens as it came', async () => {
  const { bring, agent, gave, ask, kestrel } = await open();
  await bring(agent('runs', 8, calls('c1', 'Bash', { command: 'wc Plan.md' })), gave('counted', 8, 'c1', '7 40 212 Plan.md'), agent('says', 9, says('Seven lines.')));
  const { key } = kestrel.held('Halden').find(({ id }) => id === 'counted')! as unknown as { key: string };
  const page = await ask({ read: key });
  assert.deepEqual([page.first, page.of, page.entries[0]!.did, page.entries[0]!.text], [1, 2, 'ran a command', { outside: '7 40 212 Plan.md' }]);
  const exact = await ask({ read: key, exact: true });
  assert.deepEqual([exact.entries[0]!.who, exact.of, exact.entries[0]!.text], ['as its source gave it', 1, { outside: gave('counted', 8, 'c1', '7 40 212 Plan.md').text }]);
});

test('a long conversation goes on page by page, none longer than 12,000 characters, and nothing is missing or stands twice', async () => {
  const { bring, person, ask, keyOf } = await open();
  const long = Array.from({ length: 5000 }, (_, n) => `shelf${n}`).join(' ');
  const all = ['The pallets.', 'x'.repeat(5000), 'y'.repeat(5000), 'z'.repeat(5000), long, 'The ramp.'];
  await bring(...all.map((text, n) => person(`${n}`, n, text)));
  let page = await ask({ read: await keyOf('pallets') });
  const pages = [page];
  while (page.next) pages.push(page = await ask({ next: page.next }));
  for (const { lines } of pages) assert.ok(lines.join('\n').length <= 12_000, `${lines.join('\n').length}`);
  const entries = pages.flatMap((one) => one.entries);
  assert.equal(entries.reduce((so, { text, on }) => `${so}${on ? '' : '|'}${text!.outside}`, ''), all.map((one) => `|${one}`).join(''));
  assert.deepEqual([pages.length > 4, pages[0]!.last, pages.at(-1)!.last], [true, 3, 6]);
  assert.match(pages.find(({ entries: [one] }) => one!.on)!.lines.join('\n'), /\n14:04 {2}nobody knows who, goes on\n/);
});

test('a page that goes on ends where the conversation ended at the first page, whatever comes in meanwhile', async () => {
  const { bring, person, ask, keyOf } = await open();
  await bring(person('one', 1, 'The pallets.'), person('two', 2, 'x'.repeat(11_000)), person('four', 4, 'y'.repeat(11_000)));
  const first = await ask({ read: await keyOf('pallets') });
  await bring(person('three', 3, 'The ramp.'), person('five', 5, 'The crane.'));
  const second = await ask({ next: first.next! });
  const third = second.next === undefined ? undefined : await ask({ next: second.next });
  assert.deepEqual([...textsOf(second), ...third ? textsOf(third) : []].map((text) => text!.slice(0, 9)), ['The ramp.', 'yyyyyyyyy']);
  const again = await ask({ next: first.next! });
  assert.deepEqual(textsOf(again), textsOf(second), 'the same key gives the same page');
});

test('what T3 cut out of a text is said where it is missing', async () => {
  const { ask, does, minute } = await withT3();
  const ran = (id: string, output: string, more: object = {}) => does('entry', 'one', id, 'command_execution', { input: `count ${id}`, output, ...more });
  await ran('middle', 'one crate\n[12400 characters truncated]\nnine crates');
  await ran('end', `${'x'.repeat(300)}\n… output truncated for transport`);
  await ran('first', 'y'.repeat(30_000));
  await ran('named', 'z'.repeat(30_000), { savedOutputPath: '/tmp/output' });
  await ran('own', 'a … and [some lines truncated] … z');
  await ran('eight', 'w'.repeat(8000));
  await minute();
  let page = await ask({ read: (await ask({ words: ['crates'] })).results[0]!.key, whole: true });
  const texts = new Map<string, string>();
  for (let did = ''; ; page = await ask({ next: page.next! })) {
    for (const one of page.entries as (Entry & { about?: Out })[]) {
      did = one.about?.outside ?? did;
      texts.set(did, `${texts.get(did) ?? ''}${one.text?.outside ?? ''}`);
    }
    if (!page.next) break;
  }
  assert.equal(texts.get('count middle'), 'one crate\n[T3 cut 12,400 characters out of the middle]\nnine crates'.replace('crate\n[', 'crate\n\n[').replace(']\nnine', ']\n\nnine'));
  assert.equal(texts.get('count end')!.slice(299), 'x\n[T3 kept the first 300 characters, and the file with the rest was gone]');
  assert.equal(texts.get('count first')!.slice(29_999), 'y\n[T3 kept the first 30,000 characters, and names no file with the rest]');
  assert.equal(texts.get('count named')!.slice(29_999), 'z\n[T3 kept the first 30,000 characters, and the file with the rest was gone]');
  assert.equal(texts.get('count own'), 'a … and [some lines truncated] … z', 'what an agent\'s program cut has its own mark');
  assert.equal(texts.get('count eight'), 'w'.repeat(8000), 'Claude Code is not cut there');
});

test('a file with a name longer than a page ends on its page, and the next one goes on behind it', async () => {
  const { ask, bring, person, agent, keyOf } = await open();
  await bring(person('one', 1, 'Read the crates.'), agent('two', 2, { type: 'tool_use', id: 'c1', name: 'Read', input: { file_path: `/work/${'crates '.repeat(2000)}` } }), person('three', 3, 'Thank you.'));
  let page = await ask({ read: await keyOf('crates'), whole: true });
  const all = [...page.entries];
  for (let pages = 1; page.next; pages++) {
    assert.ok(pages < 5, 'the pages end');
    all.push(...(page = await ask({ next: page.next })).entries);
  }
  assert.deepEqual(all.map(({ did, text }) => did ?? text!.outside), ['Read the crates.', 'read a file', 'Thank you.']);
});

test('of the program that keeps only the end, a result of exactly 8,000 characters counts as cut', async () => {
  const { ask, does, minute } = await withT3('copilot');
  await does('entry', 'one', 'ran', 'command_execution', { input: 'count', output: 'w'.repeat(8000) });
  await minute();
  const page = await ask({ read: (await ask({ words: ['crates'] })).results[0]!.key, whole: true });
  assert.ok(page.lines.some((one) => one.startsWith('Conversation with Copilot · ')));
  assert.equal(page.entries.at(-1)!.text!.outside.slice(0, 80), `[T3 kept the last 8,000 characters, and names no file with the rest]\n${'w'.repeat(11)}`);
});

test('a turn that the person took back is said to be, on each of its entries', async () => {
  const { ask, does, minute } = await withT3();
  await does('says', 'one', 'forget', 'Forget the ramp.', { run: 'run-2' });
  await does('turn', 'one', 'run-2', 'rolled_back');
  await minute();
  const { lines } = await ask({ read: (await ask({ words: ['crates'] })).results[0]!.key });
  assert.deepEqual(lines.join('\n').match(/^\d\d:\d\d .*$/gm), ['09:31  the person, typed or pasted', '09:31  the person, typed or pasted, taken back by the person']);
});

for (const [what, question] of [['a negative number of entries', { before: -1 }], ['half an entry', { after: 1.5 }], ['a word for a number', { before: 'all' }], ['a field nobody knows', { page: 2 }], ['two keys', { next: 'ke-next-1' }]] as [string, object][]) {
  test(`a page with ${what} is refused in its own words`, async () => {
    const { ask } = await open();
    const { lines, ...said } = await ask({ read: 'ke-0000000000', ...question });
    assert.deepEqual([said, lines], [{ area: 'Halden', refused: 'no such page' }, ['A page is asked for with a key, or with --next, and with whole numbers of entries.']]);
  });
}

test('a piece whose file is damaged is said to be unreadable, and what stands beside it is shown', async () => {
  const { world, bring, person, agent, gave, ask, keyOf, kestrel } = await open();
  await bring(person('one', 1, 'The pallets.'), agent('runs', 2, calls('c1', 'Bash', { command: 'wc Plan.md' })), gave('counted', 2, 'c1', '7 40 212 Plan.md'));
  await kestrel.spoil('Halden', 'a line');
  await world.pass(1);
  const page = await ask({ read: await keyOf('pallets') });
  assert.deepEqual(textsOf(page), ['The pallets.', '[this could not be read]']);
});
