import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { sumOf } from '../../src/taker/bringing/domain/copy.ts';

const MINUTE = 60;
const SAID = '2026-06-03T08:55:00.000Z';
const card = (name: string) => ({ area: 1, name, agents_on: ['this computer'], recognise: { folders: [`/work/${name}`] }, sources: [{ kind: 'older', on: 'kestrel' }] });
type Item = Record<string, unknown>;
type Outside = { outside: string };
type Result = { key: string; who: string; kind: string; source: string; computer: string; at: string; name?: Outside; title: Outside; text: Outside; id: Outside; names: Outside[] };
type Said = { looked: string; upTo: string; lines: string[]; results: Result[]; gaps: object[]; notes: { note: string; things?: number; lacks?: Record<string, number> }[]; entries?: { key: string; who: string; name?: Outside; text?: Outside }[]; refused?: string; title?: Outside };
const thing = (at: number, kind: string, more: Item = {}): Item => ({ at, from: 'cabinet', id: `${kind}/${at}`, version: 1, kind, area: 'Halden', said: SAID, ...more });
const words = (id: string, content: string, more: Item = {}) => JSON.stringify({ type: 'user', uuid: id, sessionId: 'returns', message: { role: 'user', content }, ...more });
const line = (at: number, text: string, more: Item = {}) => thing(at, 'line', { program: 'Claude Code', conversation: 'returns', computer: 'finch', line: at, words: text, ...more });
const row = (at: number, table: string, key: string, its: Item, more: Item = {}) => thing(at, 'row', { table: `orchestration_v2_projection_${table}`, thread: 'floor', computer: 'finch', words: JSON.stringify({ key: JSON.stringify([key]), u: SAID, row: { thread_id: 'floor', ...its } }), ...more });
const message = (id: string, text: string, more: Item = {}) => ({ run_id: 'r1', created_at: SAID, updated_at: SAID, payload_json: JSON.stringify({ id, role: 'user', createdBy: 'user', creationSource: 'web', text, ...more }) });
const own = (id: string, content: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: SAID, text: words(id, content), ...more });

/** Kestrel with these things of an older archive in its store, and the search done with them. */
async function open(items: Item[], more: Item = {}, areas = ['Halden', 'Studio']) {
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { keys: ['kestrel'], cards: Object.fromEntries(areas.map((name) => [`${name}.json`, card(name)])) } } });
  const kestrel = world.on('kestrel');
  await kestrel.taker('start');
  await world.pass(MINUTE);
  await kestrel.taker('kill');
  await kestrel.taker('tool', 'cabinet', { items, older: true, ...more });
  await kestrel.taker('start');
  await world.pass(2 * MINUTE);
  const ask = async (question: object, area = 'Halden') => (await kestrel.ask(area, question)).said as unknown as Said;
  const find = async (...all: string[]) => (await ask({ words: all })).results;
  return { world, kestrel, ask, find, bring: async (...things: ReturnType<typeof own>[]) => { await kestrel.bring(things); await world.pass(MINUTE); } };
}
const told = (all: Result[]) => all.map(({ who, text }) => [who, text.outside]);

test('what an older archive handed over is found and opened like all else, by its key here and by the one that it had there', async () => {
  const { find, ask } = await open([line(1, words('l1', 'The scanners land in January.'), { was: ['c-17'], who: 'typed', who_by: 'line' }), line(2, words('l2', 'Then count the shelves.'))]);
  const [found, ...more] = await find('scanners');
  assert.deepEqual([more, found!.kind, found!.source, found!.computer, found!.at, found!.who, found!.names], [[], 'conversation', 'claude-code', 'finch', SAID, 'the person, typed', [{ outside: 'c-17' }]]);
  for (const read of [found!.key, 'c-17']) {
    const { entries } = await ask({ read, whole: true });
    assert.deepEqual(entries!.map(({ who, text }) => [who, text!.outside]), [['the person, typed', 'The scanners land in January.'], ['nobody knows who', 'Then count the shelves.']]);
  }
  assert.deepEqual((await ask({ read: 'c-17', exact: true })).entries!.map(({ text }) => text!.outside), [words('l1', 'The scanners land in January.')]);
  assert.equal((await ask({ words: ['scanners'] }, 'Studio')).results.length, 0);
});

test('a line that came from both stands once and has one key, whichever was first, and the one that knows who wrote it stands', async () => {
  const text = 'The scanners land in January.';
  for (const isFirst of [true, false]) {
    const { kestrel, world, find, ask, bring } = await open(isFirst ? [line(1, words('l1', text), { who: 'typed', who_by: 't3' })] : []);
    const first = isFirst ? (await find('scanners'))[0]!.key : undefined;
    await bring(own('l1', text));
    if (!isFirst) {
      await kestrel.taker('tool', 'cabinet', { items: [line(1, words('l1', text), { who: 'typed', who_by: 't3' })], older: true });
      await world.pass(2 * MINUTE);
    }
    const found = await find('scanners');
    assert.deepEqual(told(found), [['the person, typed or pasted', text]]);
    if (first) assert.equal(found[0]!.key, first);
    assert.equal((await ask({ read: found[0]!.key, whole: true })).entries!.length, 1);
  }
});

test('an agent that another one sent out has a conversation of its own, as in the files of its program', async () => {
  const { find, bring, ask } = await open([line(1, words('l1', 'The scanners land in January.', { agentId: 'a7' })), line(2, words('l2', 'Count the scanners.'))]);
  await bring({ ...own('l1', 'The scanners land in January.'), place: 'returns/subagents/agent-a7' });
  const [one, ...more] = (await find('scanners')).filter(({ id }) => id.outside === 'l1');
  assert.deepEqual([more, (await ask({ read: one!.key, whole: true })).entries!.length], [[], 1]);
});

test('where an own source has another text of it, that one stands, whatever number the older archive gave its own', async () => {
  const { find, bring } = await open([line(1, words('l1', 'The scanners land in January.'), { version: 881, who: 'typed', who_by: 'line' })]);
  await bring(own('l1', 'The scanners land in March.'));
  assert.deepEqual(told(await find('scanners')), [['nobody knows who', 'The scanners land in March.']]);
});

test('of what the older archive had in more than one text the newest stands, in whatever order they came', async () => {
  const { find } = await open([row(1, 'messages', 'm1', message('m1', 'The scanners land in March.'), { version: 12 }), row(2, 'messages', 'm1', message('m1', 'The scanners land in January.'), { version: 9 })]);
  assert.deepEqual(told(await find('scanners')), [['the person, typed or pasted', 'The scanners land in March.']]);
});

test('what T3 and the program of an agent both have is found once, as T3 has it, and the same words of another conversation stand beside it', async () => {
  const text = 'The scanners land in January.';
  // Whether the line of the program tells who wrote it or not.
  for (const who of [{}, { who: 'typed', who_by: 'line' }]) {
    const { find } = await open([
      row(1, 'messages', 'm1', message('m1', text), { conversation: 'returns' }),
      line(2, words('l1', text), { said: '2026-06-03T09:40:00.000Z', ...who }),
      line(3, words('l2', text, { sessionId: 'audit' }), { conversation: 'audit' }),
    ]);
    assert.deepEqual((await find('scanners')).map(({ source, id }) => [source, id.outside]).toSorted(), [['claude-code', 'l2'], ['t3', 'messages/m1']]);
  }
});

test('the same words of one conversation on another day are said once more', async () => {
  const text = 'The scanners land in January.';
  const { find } = await open([row(1, 'messages', 'm1', message('m1', text), { conversation: 'returns' }), line(2, words('l1', text), { said: '2026-06-03T08:55:04.000Z' }), line(3, words('l2', text), { said: '2026-06-04T08:55:04.000Z' })]);
  assert.deepEqual((await find('scanners')).map(({ id }) => id.outside).toSorted(), ['l2', 'messages/m1']);
});

test('where nobody noted which conversation it is, both stand, for the person may have said the same in a terminal', async () => {
  const text = 'The scanners land in January.';
  const { find } = await open([row(1, 'messages', 'm1', message('m1', text)), line(2, words('l1', text), { said: '2026-06-03T08:55:04.000Z' })]);
  assert.deepEqual((await find('scanners')).map(({ id }) => id.outside).toSorted(), ['l1', 'messages/m1']);
});

test('who wrote it says the older archive only where the line and the row do not, and a guess stays one', async () => {
  const said = (at: number, who: Item, content = `scanners ${at}`) => line(at, words(`l${at}`, content), who);
  const { ask } = await open([
    said(1, { who: 'typed', who_by: 'line' }), said(2, { who: 'typed', who_by: 'guess' }), said(3, { who: 'pasted', who_by: 'line' }), said(4, { who: 'a program', who_by: 'line' }), said(5, { who: 'nobody', who_by: 'line' }), said(6, {}),
    said(7, { who: 'typed', who_by: 'line' }, '[from a program: nightly check] scanners 7'),
    row(8, 'messages', 'm8', message('m8', 'scanners 8', { creationSource: 'server' }), { who: 'an agent', who_by: 't3' }),
    row(9, 'messages', 'm9', message('m9', 'scanners 9'), { who: 'an agent', who_by: 't3' }),
  ]);
  const all = (await ask({ words: ['scanners'], limit: 20 })).results.toSorted((a, b) => a.text.outside.at(-1)!.localeCompare(b.text.outside.at(-1)!)).map(({ who }) => who);
  assert.deepEqual(all, ['the person, typed', 'probably the person', 'pasted by the person', 'a program', 'nobody knows who', 'nobody knows who', 'a program', 'an agent', 'the person, typed or pasted']);
});

test('a message, a mail, an event, a meeting and an answer say who said what, and what each is', async () => {
  const lines = [{ person: 'Lena Brandt', self: true, who: 'spoken', words: 'Do the scanners fit?' }, { person: 'Ines Marchetti', who: 'another person', words: 'The scanners fit.' }];
  const { find, ask } = await open([
    thing(1, 'message', { in: 'chat/72', person: 'Ines Marchetti', who: 'another person', words: 'No scanners before the audit.', title: 'Returns core team' }),
    thing(2, 'mail', { in: 'thread/3', person: 'Lena Brandt', self: true, who: 'typed', who_by: 'line', words: 'Send forty scanners.', title: 'Order' }),
    thing(3, 'event', { person: 'Tomas Reyl', words: '', title: 'Scanners weekly' }),
    thing(4, 'meeting', { title: 'Doors', lines }),
    thing(5, 'answer', { question: { by: 'the assistant', text: 'How many scanners?' }, words: 'Forty scanners.', who: 'answering', who_by: 'line', signed: false }),
  ]);
  assert.deepEqual((await find('scanners')).map(({ source, kind, who, name }) => [source, kind, who, name?.outside]).toSorted(), [
    ['assistant', 'other', 'an agent', 'the assistant'], ['assistant', 'other', "written down as the person's, not signed", undefined],
    ['calendar', 'other', 'nobody knows who', undefined],
    ['mail', 'other', 'the person, typed', 'Lena Brandt'], ['meetings', 'other', 'another person', 'Ines Marchetti'], ['meetings', 'other', 'the person, spoken', 'Lena Brandt'], ['teams', 'other', 'another person', 'Ines Marchetti'],
  ].toSorted());
  const [mail] = await find('forty', 'send');
  const { lines: page, title } = await ask({ read: mail!.key });
  assert.equal(title!.outside, 'Order');
  assert.match(page.join('\n'), /\nMail · 3 June 2026.* · computer unknown, through an older archive · .*entries 1 to 1 of 1\n/);
  assert.match(page.join('\n'), /Lena Brandt, the person\n.*Send forty scanners\./);
});

test('a message that was taken back there is no longer found, and a meeting with more people than one piece has places for loses nobody', async () => {
  const people = Array.from({ length: 12 }, (_, n) => ({ person: `Speaker ${n + 1}`, who: 'another person', words: `shelf number${n + 1}` }));
  const { find } = await open([
    thing(1, 'message', { id: 'message/1', in: 'chat/72', words: 'No scanners before the audit.' }), thing(2, 'message', { id: 'message/1', in: 'chat/72', version: 2, withdrawn: true, words: 'No scanners before the audit.' }),
    thing(3, 'meeting', { lines: people }), thing(4, 'mail', { words: 'A pallet.' }),
  ]);
  assert.deepEqual([(await find('scanners')).length, (await find('pallet')).length], [0, 1]);
  for (const { person, words: its } of people) assert.match((await find(...its.split(' ')))[0]!.text.outside, new RegExp(its), person);
});

test('the title that an own source gave stands, and else the newest of the older archive', async () => {
  const titled = (at: number, version: number, title: string) => row(at, 'threads', 'floor', { title, project_id: 'p1', payload_json: '{}' }, { version });
  const items = [titled(1, 12, 'Doors and shelves'), titled(2, 9, 'New thread'), row(3, 'messages', 'm1', message('m1', 'The scanners fit.'))];
  const { find, bring } = await open(items);
  assert.equal((await find('scanners'))[0]!.title.outside, 'Doors and shelves');
  await bring({ ...own('threads/floor/p1', ''), source: 't3', place: 'floor', text: JSON.stringify({ id: 'threads/floor/p1', row: { thread_id: 'floor', project_id: 'p1', title: 'The doors', payload_json: '{}' } }) });
  assert.equal((await find('scanners'))[0]!.title.outside, 'The doors');
});

test('what nobody can read of it is counted and not found, and its key opens it as it is', async () => {
  const { ask, find } = await open([thing(1, 'raw', { words: 'scanners', was: ['c-9'] }), line(2, 'scanners', { program: 'Tabulator', was: ['c-8'] }), thing(3, 'meeting', { lines: 'scanners' })]);
  assert.deepEqual([(await find('scanners')).length, (await ask({ words: ['scanners'] })).notes], [0, [{ note: 'left-out', things: 3, lacks: { line: 1, thing: 2 } }]]);
  assert.equal((JSON.parse((await ask({ read: 'c-9' })).entries![0]!.text!.outside) as Item).words, 'scanners');
  assert.deepEqual((await ask({ read: 'c-8' })).entries!.map(({ who, text }) => [who, text!.outside]), [['as its source gave it', 'scanners']]);
});

const beside = (text: string) => [{ name: 'words', sum: sumOf(Buffer.from(text)), bytes: Buffer.byteLength(text) }];
/** Things of the kind `file`, by their paths, and the bytes that the older archive gives for them. */
const filed = (all: Record<string, string>, more: Item = { collection: 'Notes' }) => ({
  items: Object.entries(all).map(([path, text], n) => thing(n + 1, 'file', { path, files: beside(text), was: [`c-${n + 1}`], ...more })),
  files: Object.fromEntries(Object.entries(all).map(([, text], n) => [`file/${n + 1} words`, text])),
});

test('a text that an older archive kept as a file is found by its words, under its folder and name, and opened alone and whole', async () => {
  const [plan, other] = ['# Doors\n\n  The scanners fit through the wide ones.\n', 'Nothing of that kind.'];
  const { items, files } = filed({ 'notes/Returns/plan.md': plan, 'notes/Returns/other.md': other });
  const { ask, find } = await open(items, { files });
  const [found, ...more] = await find('scanners', 'wide');
  assert.deepEqual([more, found!.who, found!.title.outside], [[], "the file's words", 'notes/Returns/plan.md']);
  assert.deepEqual((await find('plan')).length, 1);
  for (const question of [{ read: found!.key }, { read: 'c-1', whole: true }, { read: 'c-1', exact: true }]) assert.deepEqual((await ask(question)).entries!.map(({ text }) => text!.outside), [plan]);
  assert.deepEqual((await ask({ words: ['scanners'] })).notes, []);
  assert.deepEqual((await ask({ read: found!.key }, 'Studio')).refused, 'no such key');
});

test('a long text goes on from page to page until all of it was given, and an answer says how much of it is searched', async () => {
  const long = `${'Paid 5 € in the hall 🌊. '.repeat(50_000)}The scanners.`;
  const { items, files } = filed({ 'notes/long.txt': long });
  const { ask, find } = await open(items, { files, step: 1 << 20 });
  assert.deepEqual([(await find('hall')).length, (await find('scanners')).length], [1, 0]);
  const { notes, lines } = await ask({ words: ['hall'] });
  assert.deepEqual(notes, [{ note: 'left-out', things: 1, lacks: { long: 1 } }]);
  assert.ok(lines.includes('1 thing that came could not be read whole: 1 long text of which only the first 1,000,000 bytes are searched. What was not read is not searched.'));
  let all = '';
  let page = await ask({ read: 'c-1', whole: true }) as Said & { next?: string };
  for (let n = 0; n < 4; n++) {
    all += page.entries![0]!.text!.outside;
    page = await ask({ next: page.next! }) as typeof page;
  }
  assert.ok(all.length > 40_000 && long.startsWith(all));
});

test('files that are too much for one step are all searched', async () => {
  const { items, files } = filed(Object.fromEntries([1, 2, 3, 4].map((n) => [`notes/${n}.txt`, `${'-'.repeat(300_000)} The scanners ${n}.`])));
  const { ask, find } = await open(items, { files, step: 1 << 20 });
  assert.deepEqual([(await find('scanners')).length, (await ask({ words: ['scanners'] })).notes], [4, []]);
});

test('what is no text stands in the answer by its kind, and says what it is when it is opened', async () => {
  const inside = 'no\0text';
  const { items, files } = filed({ 'notes/plan.pdf': 'PDF', 'notes/a.png': 'one', 'notes/b.png': 'two', 'notes/odd.md': inside, 'returns/tool-results/print.txt': 'The scanners were printed.' }, { conversation: 'returns' });
  const { ask, find } = await open([...items, thing(9, 'mail', { words: 'See the plan.', files: beside('x') }), thing(10, 'raw', { words: 'odd' }), line(11, 'no JSON')], { files: { ...files, 'mail/9 words': 'x' } });
  const { notes, lines } = await ask({ words: ['plan'] });
  assert.deepEqual(notes, [{ note: 'left-out', things: 7, lacks: { attached: 1, file: 1, line: 1, pdf: 1, picture: 2, thing: 1 } }]);
  assert.ok(lines.includes('7 things that came could not be read whole: 2 pictures, 1 message with something attached, 1 other file that is no text, 1 line of a conversation, 1 PDF file, 1 other thing. What was not read is not searched.'), lines[1]);
  assert.deepEqual([(await find('scanners')).length, (await ask({ read: 'c-5' })).entries![0]!.text!.outside], [0, 'The scanners were printed.']);
  const { key } = (await find('odd'))[0]!;
  assert.equal((await ask({ read: key })).entries![0]!.text!.outside, `[no text: a file of another kind, 7 bytes. To have it as a file: records read ${key} --into <file>]`);
});

test('the bytes of a file go into a new one in as many parts as it takes, and nothing that stands there is changed', async () => {
  const film = `\0${'reel '.repeat(300_000)}`;
  const { items, files } = filed({ 'notes/doors.mp4': film });
  const { kestrel } = await open(items, { files, step: 1 << 20 }, ['Halden']);
  const into = async (key: string, path: string) => (await kestrel.types("nobody's", 'read', key, '--into', path)).said as { code: number; text: string };
  const { code, text } = await into('c-1', '/work/doors.mp4');
  assert.deepEqual([code, text.startsWith('Written, as it was: /work/doors.mp4, 1,500,001 bytes. [records:from '), Buffer.from(kestrel.laidDown('/work/doors.mp4')!).equals(Buffer.from(film))], [0, true, true]);
  assert.deepEqual(await into('c-1', '/work/doors.mp4'), { code: 1, text: 'Nothing was written: something stands at /work/doors.mp4 already. Name a new file.' });
  assert.deepEqual([await into('c-7', '/work/other'), kestrel.laidDown('/work/other')], [{ code: 1, text: 'No such key here: c-7.' }, undefined]);
});

test('a file of an older archive that an earlier release did not read is searched by itself once a newer one starts', async () => {
  const { items, files } = filed({ 'notes/plan.md': 'The scanners fit.', 'notes/a.png': 'one' });
  const { ask, find, kestrel, world } = await open([], {});
  await kestrel.readsLess('no word');
  await kestrel.taker('tool', 'cabinet', { items, files, older: true });
  await world.pass(2 * MINUTE);
  assert.deepEqual([(await find('scanners')).length, (await ask({ words: ['scanners'] })).notes[0]!.things], [0, 2]);
  await kestrel.readsLess(false);
  await kestrel.kill('writer');
  // Nothing of an older archive comes for an hour first.
  await world.pass(62 * MINUTE);
  const { results, notes } = await ask({ words: ['scanners'] });
  assert.deepEqual([results.length, notes], [1, [{ note: 'left-out', things: 1, lacks: { picture: 1 } }]]);
});

test('nothing of it that is kept apart is found or opened, also when the same words stand beside', async () => {
  const { ask, find } = await open([thing(1, 'message', { apart: true, words: 'The scanners are secret.', was: ['c-1'] }), thing(2, 'message', { words: 'The scanners fit.' })]);
  assert.deepEqual(told(await find('scanners')), [['nobody knows who', 'The scanners fit.']]);
  assert.equal((await ask({ read: 'c-1' })).refused, 'no such key');
});

test('once its folder is taken away nothing of it is found, and what came from its own source stays', async () => {
  const text = 'The scanners land in January.';
  const { world, kestrel, find, bring } = await open([line(1, words('l1', text), { who: 'typed', who_by: 'line' }), line(2, words('l2', 'The scanners fit.'))]);
  await bring(own('l1', text));
  await kestrel.taker('kill');
  await kestrel.kill('writer', 'before');
  await kestrel.card('Halden.json', card('Halden'));
  await kestrel.dropOlder('Halden');
  await kestrel.bring([]);
  await world.pass(MINUTE);
  assert.deepEqual(told(await find('scanners')), [['nobody knows who', text]]);
});

const COMING = [{ reason: 'older-coming', name: 'Cabinet' }];
test('until an older archive had no more once, each area into which it may hand something says so by its name', async () => {
  const { world, kestrel, ask } = await open([line(1, words('l1', 'The scanners land in January.'))], { called: 'Cabinet', says: 'broken' });
  await kestrel.card('Garden.json', { ...card('Garden'), sources: [] });
  await kestrel.allows();
  const gaps = async (area?: string) => { await world.pass(3 * MINUTE); const { looked, gaps } = await ask({ words: ['scanners'] }, area); return [looked, gaps]; };
  assert.deepEqual([await gaps(), await gaps('Studio'), await gaps('Garden')], [['part', COMING], ['part', COMING], ['through', []]]);
  await kestrel.taker('tool', 'cabinet', { says: undefined });
  assert.deepEqual([await gaps(), await gaps('Studio')], [['through', []], ['through', []]]);
  await kestrel.taker('tool', 'cabinet', { items: [line(1, words('l1', 'The scanners land in January.')), line(2, words('l2', 'Then the shelves.'))] });
  await world.pass(3 * MINUTE);
  assert.deepEqual(await gaps(), ['through', []]);
  // What it says from now on is as new as with any other source, also when it cannot give all of it at once.
  await kestrel.taker('tool', 'cabinet', { items: [...Array.from({ length: 102 }, (_, n) => line(n + 1, words(`l${n + 1}`, `Shelf ${n}.`))), line(103, words('last', 'The doors.'), { area: 'nowhere' })] });
  await world.pass(3 * MINUTE);
  await kestrel.taker('tool', 'cabinet', { says: 'broken' });
  await kestrel.taker('kill');
  await kestrel.taker('start');
  assert.deepEqual(await gaps(), ['through', []]);
});

test('an older archive that is gone from the computer before all of it came is still named', async () => {
  const items = [...Array.from({ length: 100 }, (_, n) => line(n + 1, words(`l${n}`, `Shelf ${n}.`))), line(101, words('last', 'The scanners.'), { area: 'nowhere' })];
  const { world, kestrel, ask } = await open(items, { called: 'Cabinet' });
  assert.deepEqual((await ask({ words: ['shelf'] })).gaps, COMING);
  await kestrel.taker('tool', 'cabinet', { torn: true });
  await world.pass(3 * MINUTE);
  assert.deepEqual((await ask({ words: ['shelf'] })).gaps, [{ reason: 'older-coming', name: 'cabinet' }]);
});

test('while the index is behind with an older archive an answer sends there too, and never says that the own sources are behind', async () => {
  const { world, kestrel, ask, bring } = await open([]);
  await bring(own('one', 'The first scanners.'));
  await kestrel.fault('writer', 'index', 'always');
  await kestrel.fill('index', 100_000);
  await kestrel.taker('tool', 'cabinet', { items: [line(1, words('l1', 'The scanners land in January.'))] });
  await world.pass(3 * MINUTE);
  const soon = await ask({ words: ['scanners'] });
  await world.pass(61 * MINUTE);
  const later = await ask({ words: ['scanners'] });
  assert.deepEqual([soon.looked, soon.gaps, later.looked, later.gaps], ['through', [], 'part', [{ reason: 'older-coming' }]]);
  assert.ok(soon.upTo < later.upTo);
});

test('an index that is made anew has the own sources first, and says of the older archive alone that it is not all there', async () => {
  const { world, kestrel, ask, bring } = await open([line(1, words('l1', 'The scanners land in January.'))]);
  await bring(own('one', 'The first scanners.'));
  await kestrel.spoil('Halden', 'chokes', true);
  await kestrel.lose('index');
  await kestrel.kill('writer', 'before');
  await kestrel.bring([own('two', 'The second scanners.')]);
  await world.pass(3);
  const { looked, gaps, results } = await ask({ words: ['scanners'] });
  assert.deepEqual([looked, gaps, results.map(({ id }) => id.outside).toSorted()], ['part', [{ reason: 'older-coming' }], ['one', 'two']]);
});

test('what an older archive has for one area holds up nothing new of another', async () => {
  const both = ['Halden', 'Studio'];
  const { world, kestrel, ask } = await open(both.map((area, n) => line(n + 1, words(`l${n}`, 'The scanners land in January.'), { area })));
  // The writer ends whenever it reads something of the older archive.
  for (const area of both) await kestrel.spoil(area, 'chokes', true);
  await kestrel.lose('index');
  await kestrel.kill('writer', 'before');
  await kestrel.bring(both.map((area) => own(area, 'The first scanners.', { area, place: area })));
  await world.pass(3);
  for (const area of both) assert.deepEqual((await ask({ words: ['scanners'] }, area)).results.map(({ id }) => id.outside), [area]);
});

test('an area that waits for the room to write its index anew does not hold up what an older archive has for another', async () => {
  const { world, kestrel, ask, bring } = await open([]);
  await bring(own('one', 'The first scanners.'));
  await kestrel.spoil('Halden', 'gone');
  await kestrel.fill('anew', 1000);
  await kestrel.kill('writer', 'before');
  await bring(own('two', 'The second scanners.'));
  await kestrel.taker('tool', 'cabinet', { items: [line(1, words('l1', 'The scanners land in January.'), { area: 'Studio' })] });
  await world.pass(3 * MINUTE);
  assert.deepEqual((await ask({ words: ['scanners'] }, 'Studio')).results.map(({ id }) => id.outside), ['l1']);
});

test('a week of an older archive that cannot be read is named by its Monday like any other', async () => {
  const { world, kestrel, ask } = await open([line(1, words('l1', 'The scanners land in January.')), line(2, words('l2', 'More scanners.'))]);
  await kestrel.spoil('Halden', 'whole', true);
  await kestrel.lose('index');
  await kestrel.kill('writer', 'before');
  await kestrel.bring([own('one', 'The first scanners.')]);
  await world.pass(5 * MINUTE);
  const { gaps } = await ask({ words: ['scanners'] });
  assert.deepEqual(gaps, [{ reason: 'damaged', week: '2026-06-01' }]);
});

test('a week of an older archive that nobody can read any more is damaged, and no more on its way', async () => {
  const { world, kestrel, ask } = await open([]);
  await kestrel.fault('writer', 'index', 'always');
  await kestrel.fill('index', 100_000);
  await kestrel.taker('tool', 'cabinet', { items: [line(1, words('l1', 'The scanners land in January.'))] });
  await world.pass(3 * MINUTE);
  await kestrel.spoil('Halden', 'whole', true);
  await world.pass(61 * MINUTE);
  assert.deepEqual((await ask({ words: ['scanners'] })).gaps, [{ reason: 'damaged', week: '2026-06-01' }]);
});

test('when the register of an older archive is lost the own sources still answer, and the answer sends to the older archive', async () => {
  const { kestrel, ask, bring } = await open([line(1, words('l1', 'The scanners land in January.'))]);
  await bring(own('one', 'The first scanners.'));
  await kestrel.lose('register of the older');
  const { looked, gaps, results } = await ask({ words: ['first'] });
  assert.deepEqual([looked, gaps, results.length], ['part', [{ reason: 'older-coming' }], 1]);
});

test('an old conversation with Codex or Copilot is found and opened with who spoke and what the agent did, and nothing is said to be missing in it', async () => {
  const long = 'x'.repeat(8000);
  const item = (type: string, its: Item) => JSON.stringify({ timestamp: SAID, type: 'response_item', payload: { type, ...its } });
  const event = (type: string, data: Item) => JSON.stringify({ type, id: 'event', timestamp: SAID, data });
  const codex = [
    item('message', { role: 'user', content: [{ type: 'input_text', text: 'Count the scanners.' }] }), item('function_call', { call_id: 'c', name: 'shell', arguments: '{"command":["bash","-lc","ls scanners"]}' }),
    item('function_call_output', { call_id: 'c', output: long }), item('message', { role: 'assistant', content: [{ type: 'output_text', text: 'Three scanners.' }] }),
  ];
  const copilot = [
    event('user.message', { content: 'Count the shelves.', messageId: 'm' }), event('tool.execution_start', { toolCallId: 'c', toolName: 'bash', arguments: { command: 'ls shelves' } }),
    event('tool.execution_complete', { toolCallId: 'c', result: { content: long } }), event('assistant.message', { content: 'Four shelves.', messageId: 'n' }),
  ];
  const { ask, find } = await open([
    ...codex.map((text, at) => line(at + 1, text, { program: 'Codex', conversation: 'old-1' })), ...copilot.map((text, at) => line(at + 11, text, { program: 'Copilot', conversation: 'old-2', ...at ? {} : { who: 'typed', who_by: 'line' } })),
  ]);
  for (const [word, source, program, who, asked, did, answer] of [
    ['scanners', 'codex', 'Codex', 'nobody knows who', 'Count the scanners.', 'ls scanners', 'Three scanners.'], ['shelves', 'copilot', 'Copilot', 'the person, typed', 'Count the shelves.', 'ls shelves', 'Four shelves.'],
  ] as const) {
    const found = await find(word);
    assert.deepEqual([[...new Set(found.map((one) => one.source))], told(found).toSorted()], [[source], [['an agent', answer], [who, asked]].toSorted()]);
    const { entries, lines } = await ask({ read: found[0]!.key, whole: true }) as unknown as { lines: string[]; entries: { who: string; name?: Outside; did?: string; about?: Outside; text?: Outside }[] };
    assert.deepEqual(entries.map((one) => [one.who, one.name?.outside ?? one.name, one.did, one.about?.outside, one.text?.outside]), [[who, undefined, undefined, undefined, asked], ['an agent', program, 'ran a command', did, long], ['an agent', program, undefined, undefined, answer]]);
    assert.ok(!lines.some((one) => /cut|kept only/.test(one)));
  }
});

test('an ID number in a command of an old Codex conversation goes apart, with what came back, and the talk around it stays', async () => {
  const item = (type: string, its: Item) => JSON.stringify({ timestamp: SAID, type: 'response_item', payload: { type, ...its } });
  const its = { program: 'Codex', conversation: 'old-1' };
  const { find, ask } = await open([
    line(1, item('function_call', { call_id: 'c', name: 'shell', arguments: '{"command":["cat","44051401359"]}' }), its), line(2, item('function_call_output', { call_id: 'c', output: 'a driver' }), its),
    line(3, item('message', { role: 'assistant', content: [{ type: 'output_text', text: 'One driver.' }] }), its),
  ]);
  const [found] = await find('driver');
  const { lines } = await ask({ read: found!.key, whole: true });
  assert.ok(lines.some((one) => one.includes('One driver.')) && !lines.some((one) => /44051401359|a driver/.test(one)));
});
