import assert from 'node:assert/strict';
import test from 'node:test';
import { openWorld } from '../../sim/world.ts';
import { LAPTOP } from '../../sim/worlds/laptop.ts';
import { SAID, WHOLE_QUESTIONS } from '../../sim/worlds/polish.ts';

type Result = { key: string; source: string; place: { outside: string }; id: { outside: string }; names: { outside: string }[]; computer: string; at: string; title: { outside: string }; text: { outside: string }; before?: true; after?: true; without: string[] };
type Found = { looked?: string; reason?: string; refused?: string; about?: string; results: Result[]; more: boolean; leftNothing: string[]; gaps: object[]; notes: { note: string; things?: number; word?: string; words?: string[] }[]; lines: string[] };

const AT = '2026-12-15T08:00:00.000Z';
const thing = (id: string, text: string, more: object = {}) => ({ area: 'Halden', source: 'claude-code', place: 'returns', id, version: '1', said: AT, text, ...more });
const line = (id: string, fields: object, more: object = {}) => thing(id, JSON.stringify({ uuid: id, sessionId: 'returns', timestamp: AT, ...fields }), more);
const user = (id: string, content: unknown, more: object = {}) => line(id, { type: 'user', message: { role: 'user', content } }, more);
const named = (id: string, customTitle: string, more: object = {}) => line(id, { type: 'custom-title', customTitle }, more);
const file = (id: string, text: string, more: object = {}) => thing(id, text, { source: 'workspace', place: 'Returns', version: text, ...more });

const open = async (weighed?: number) => {
  const { kestrel: laptop } = LAPTOP.computers;
  const world = await openWorld({ ...LAPTOP, computers: { kestrel: { ...laptop!, ...weighed ? { weighed } : {} } } });
  const kestrel = world.on('kestrel');
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer'], sources: [{ kind: 'workspace', on: 'this computer' }] });
  await kestrel.allows();
  await kestrel.beat();
  return {
    world, kestrel,
    bring: async (...things: Parameters<typeof kestrel.bring>[0]) => {
      assert.deepEqual((await kestrel.bring(things)).said, things.map(() => 'here'));
      await world.pass(2);
    },
    find: async (words: unknown, more: object = {}) => (await kestrel.ask('Halden', { words: Array.isArray(words) ? words : [words], ...more })).said as Found,
    entries: (id: string, more: object = {}) => kestrel.entries('Halden', { source: 'claude-code', place: 'returns', id, ...more }),
  };
};
const ids = (found: Found) => found.results.map((one) => one.id.outside);
const common = (found: Found) => found.notes.flatMap(({ word }) => word ?? []);
const notLookedFor = (found: Found) => found.notes.flatMap(({ words }) => words ?? []);
/** So many things that came could not be read. */
const leftOut = (found: Found) => found.notes.find(({ note }) => note === 'left-out')?.things ?? 0;

test('a message is found by its words, and stands there with its conversation, its time and its computer', async () => {
  const { bring, find, kestrel } = await open();
  await bring(user('one', 'The refunds wait for the audit.'), named('title', 'Returns weekly'));
  const { results, lines, ...others } = await find(['refund', 'audit']);
  assert.match(results[0]!.key, /^ke-[a-z0-9]{10}$/);
  assert.deepEqual(results, [{ key: results[0]!.key, kind: 'conversation', with: 'Claude Code', source: 'claude-code', place: { outside: 'returns' }, id: { outside: 'one' }, names: [], computer: 'kestrel', at: AT, who: 'nobody knows who', title: { outside: 'Returns weekly' }, text: { outside: 'The refunds wait for the audit.' }, without: [] }]);
  assert.deepEqual(others, { area: 'Halden', looked: 'through', upTo: (kestrel.held('Halden')).at(-1)!.came, words: ['refund', 'audit'], filters: {}, limit: 8, more: false, leftNothing: [], gaps: [], notes: [] });
  assert.equal(lines[0], 'Looked through Halden up to 15 December 2026, 08:30.');
});

test('what came is found soon after, and not only when the program starts again', async () => {
  const { world, kestrel, find } = await open();
  // What the start itself does is over.
  await world.pass(5);
  await kestrel.bring([user('one', 'The refunds wait.')]);
  assert.equal((await find('refund')).reason, 'no-index');
  await world.pass(1);
  assert.deepEqual(ids(await find('refund')), ['one']);
});

const picture = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } };
const SILENT: [string, object, object[]][] = [
  ['the result of a command', { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call-1', content: 'forklift' }] } }, [{ is: 'result', id: 'call-1' }]],
  ['a command', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: 'Bash', input: { command: 'forklift' } }] } }, [{ is: 'command', id: 'call-1' }]],
  ['thinking', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'forklift' }] } }, [{ is: 'thinking', id: 'silent' }]],
  ['words that wait, which stand in a message later', { type: 'queue-operation', operation: 'enqueue', content: 'forklift' }, [{ is: 'words', id: 'silent' }]],
  ['the last words, which stand in a message', { type: 'last-prompt', lastPrompt: 'forklift' }, [{ is: 'words' }]],
];
for (const [what, fields, parts] of SILENT) {
  test(`${what} has an entry, and no search finds it`, async () => {
    const { bring, find, entries } = await open();
    await bring(line('silent', fields), user('one', 'The audit.'));
    assert.deepEqual((await find('forklift')).results, []);
    assert.partialDeepStrictEqual(await entries('silent'), [{ id: 'silent', says: false, holds: { parts } }]);
  });
}

test('words beside a result, and words typed while the agent was busy, are found', async () => {
  const { bring, find } = await open();
  await bring(
    user('one', [{ type: 'tool_result', tool_use_id: 'call-1', content: 'shelves' }, { type: 'text', text: 'Now the forklift.' }]),
    line('two', { type: 'attachment', attachment: { type: 'queued_command', prompt: 'And the scanners?', commandMode: 'prompt' } }),
    line('three', { type: 'system', subtype: 'local_command', content: '/rename ledger' }),
  );
  assert.deepEqual([ids(await find('forklift')), ids(await find('scanner')), ids(await find('ledger')), ids(await find('shelves'))], [['one'], ['two'], ['three'], []]);
});

for (const [what, fields] of [
  ['an answer in a block that nobody knows', { type: 'assistant', message: { role: 'assistant', id: 'm1', usage: { input_tokens: 1 }, content: [{ type: 'spoken', spoken: 'The forklift.' }] } }],
  ['an answer beside its content', { type: 'assistant', message: { role: 'assistant', id: 'm1', usage: { input_tokens: 1 }, content: [], answer: 'The forklift.' } }],
  ['a block whose text is an object', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: { is: 'The forklift.' } }] } }],
  ['a message whose content is an object', { type: 'user', message: { role: 'user', content: { text: 'The forklift.' } } }],
  ['a document in a message', { type: 'user', message: { role: 'user', content: [{ type: 'document', source: { type: 'text', media_type: 'text/plain', data: 'The forklift.' } }] } }],
  ['an attached file', { type: 'attachment', attachment: { type: 'file', filename: 'Plan.md', content: { type: 'text', file: { filePath: 'Plan.md', content: 'The forklift.' } } } }],
] as [string, object][]) {
  test(`${what} is not searched, and is counted`, async () => {
    const { bring, find } = await open();
    await bring(line('one', fields), user('two', 'The audit.'));
    const found = await find('forklift');
    assert.deepEqual([ids(found), leftOut(found)], [[], 1]);
  });
}

test('commands, results, thinking, pictures and usage hide no words, so none of them is counted', async () => {
  const { bring, find } = await open();
  await bring(...SILENT.map(([, fields], n) => line(`${n}`, fields)), user('picture', [picture, { type: 'text', text: 'The audit.' }]), line('usage', { type: 'assistant', message: { role: 'assistant', id: 'm1', usage: { input_tokens: 1 }, content: [] } }));
  assert.equal(leftOut(await find('audit')), 0);
});

test('a strange line is found by what could be read of it, and one of which something could not be read is counted', async () => {
  const { bring, find, entries } = await open();
  await bring(user('one', [{ type: 'text', text: 'The forklift.', tone: 'low' }, { type: 'voice', words: 'shelves' }]), thing('two', '{"type":"user","mess'));
  const found = await find('forklift');
  assert.deepEqual([ids(found), found.looked, leftOut(found)], [['one'], 'through', 2]);
  assert.partialDeepStrictEqual(await entries('one'), [{ says: true, holds: { strange: true } }]);
});

test('beside a very big picture the words are found, and a line that is too long without one is counted', async () => {
  const { bring, find } = await open();
  const big = { ...picture, source: { ...picture.source, data: 'A'.repeat(5 * 1024 * 1024) } };
  await bring(user('one', [big, { type: 'text', text: 'The forklift "blue".' }, big]), user('two', 'forklift '.repeat(600_000)));
  const found = await find(['forklift', 'blue']);
  assert.deepEqual([ids(found), found.results[0]!.text, leftOut(found)], [['one'], { outside: 'The forklift "blue".' }, 1]);
});

test('a source that nobody can read yet has entries, and is counted', async () => {
  const { bring, find, entries } = await open();
  await bring(thing('one', '{"text":"The forklift."}', { source: 't3' }), user('two', 'The audit.'));
  const found = await find('forklift');
  assert.deepEqual([ids(found), leftOut(found)], [[], 1]);
  assert.equal((await entries('one', { source: 't3' })).length, 1);
});

test('a thing that came again with a further name stands once, with all its names', async () => {
  const { bring, find } = await open();
  for (const names of [undefined, ['old/2'], ['old/1', 'old/2']]) await bring(user('one', 'The refunds wait.', { names }));
  const { results } = await find('refund');
  assert.deepEqual(results.map(({ id, names }) => [id.outside, names.map((one) => one.outside)]), [['one', ['old/2', 'old/1']]]);
});

test('a higher version replaces the earlier text, whichever came first, and 10 is higher than 9', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'The forklift is blue.', { version: '9', names: ['old/1'] }), user('one', 'The forklift is red.', { version: '10' }), user('one', 'The forklift is green.', { version: '2' }));
  const found = await find('forklift');
  assert.deepEqual(found.results.map(({ text, names }) => [text.outside, names.map((one) => one.outside)]), [['The forklift is red.', ['old/1']]]);
  assert.deepEqual([(await find('blue')).results, (await find('green')).results], [[], []]);
});

test('two texts under one version are both found, each with its own names', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'It starts on Monday.', { names: ['old/1'] }), user('one', 'It starts on Friday.', { names: ['old/2'] }));
  assert.deepEqual((await find('starts')).results.map(({ text, names }) => [text.outside, names.map((one) => one.outside)]).toSorted(), [['It starts on Friday.', ['old/2']], ['It starts on Monday.', ['old/1']]]);
});

test('of a file only the newest text is found, also one that was changed back', async () => {
  const { bring, find } = await open();
  const [first, second] = [file('Plan.md', 'The scanners land on 18 January.'), file('Plan.md', 'The scanners land on 11 January.')];
  await bring(first);
  await bring(second);
  assert.deepEqual((await find('scanners')).results.map(({ title, text }) => [title.outside, text.outside]), [['Plan.md', second.text]]);
  assert.deepEqual(ids(await find('18')), []);
  await bring(first);
  assert.deepEqual([(await find('scanners')).results.map((one) => one.text.outside), ids(await find('11'))], [[first.text], []]);
  assert.deepEqual(ids(await find(['plan', 'january'])), ['Plan.md'], 'its name counts too');
});

test('a conversation is found by the name it has now, and that of a person counts before that of a program', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'The audit.'), named('t1', 'Scanner order'), line('t2', { type: 'ai-title', aiTitle: 'Forklift talk' }));
  assert.deepEqual([(await find('scanner')).results.map((one) => one.title.outside), (await find('forklift')).results], [['Scanner order'], []]);
  await bring(named('t3', 'Returns weekly'), named('t4', 'Returns weekly'));
  assert.deepEqual([(await find('scanner')).results, (await find('weekly')).results.length], [[], 1]);
  assert.equal((await find('audit')).results[0]!.title.outside, 'Returns weekly');
});

test('all the words have to stand in one text, and when nothing holds all, each result says what it lacks', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'The scanners wait for the audit.'), user('two', 'The refund of the scanner.'), user('three', 'The audit is over.'), user('four', 'Lunch.'));
  assert.deepEqual(ids(await find(['scanner', 'audit'])), ['one']);
  const { results } = await find(['scanner', 'refund', 'audit']);
  assert.deepEqual(results.map((one) => [one.id.outside, one.without]).toSorted(), [['one', ['refund']], ['three', ['scanner', 'refund']], ['two', ['audit']]]);
  assert.equal(results.at(-1)!.id.outside, 'three', 'the one that lacks most stands last');
  assert.deepEqual(ids(await find('scanner refund audit')), [], 'one wording has to stand whole');
});

test('a text with the word as it was asked for stands before one with another form, also when that form is rarer', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'Many refunds.'), user('two', 'More refunds.'), user('three', 'The refunds.'), user('other', 'It was refunded.'));
  const all = ids(await find('refunds'));
  assert.deepEqual([all.length, all.at(-1)], [4, 'other']);
});

test('of texts alike the later stands first, by when they were said and not by when they came', async () => {
  const { bring, find } = await open();
  await bring(...['2026-12-10', '2026-12-14', '2026-11-03'].map((day) => user(day, 'The forklift.', { said: `${day}T08:00:00Z` })));
  assert.deepEqual(ids(await find('forklift')), ['2026-12-14', '2026-12-10', '2026-11-03']);
});

test('one long conversation does not hide the others, and more is said to be there', async () => {
  const { bring, find } = await open();
  await bring(user('old', 'The forklift and the shelves and the audit.', { place: 'audit' }), ...Array.from({ length: 9 }, (_, n) => user(`${n}`, 'The forklift.')));
  const few = await find('forklift', { limit: 4 });
  assert.deepEqual([ids(few).at(-1), few.results.length, few.more], ['old', 4, true]);
  assert.deepEqual([(await find('forklift')).results.length, (await find('forklift', { limit: 10 })).more], [8, false]);
});

test('filters let through what they name, and one that leaves nothing over is named', async () => {
  const { bring, kestrel, world, find } = await open();
  await bring(user('early', 'The audit.', { said: '2026-12-10T23:30:00.000Z' }), user('late', 'The audit.', { said: '2026-12-11T00:30:00.000Z' }), file('Plan.md', 'The audit.', { said: '2026-12-11T09:00:00.000Z' }));
  await kestrel.card('Halden.json', { area: 1, name: 'Halden', agents_on: ['this computer', 'mill'] });
  await kestrel.allows();
  await kestrel.bring([user('from mill', 'The audit.', { place: 'audit', said: '2026-12-14T09:00:00.000Z' })], 'mill');
  await world.pass(2);
  const all = async (filters: object) => ids(await find('audit', filters)).toSorted();
  assert.deepEqual(await all({ source: 'workspace' }), ['Plan.md']);
  assert.deepEqual(await all({ computer: 'mill' }), ['from mill']);
  assert.deepEqual(await all({ day: '2026-12-11' }), ['Plan.md', 'late']);
  assert.deepEqual(await all({ from: '2026-12-11' }), ['Plan.md', 'from mill', 'late']);
  assert.deepEqual(await all({ to: '2026-12-10' }), ['early']);
  assert.deepEqual(await all({ from: '2026-12-11T00:30:00.001Z', to: '2026-12-11T10:00:00+01:00' }), ['Plan.md']);
  assert.deepEqual(await all({ 'as-of': '2026-12-11T00:30:00Z' }), ['early', 'late']);
  assert.deepEqual((await find('audit', { source: 'mail', day: '2026-12-11' })).leftNothing, ['source']);
  assert.deepEqual((await find('audit', { source: 'mail', day: '2026-12-12' })).leftNothing, ['source', 'day']);
  assert.deepEqual((await find('forklift', { source: 'workspace' })).leftNothing, []);
});

for (const [what, asked, refused] of [
  ['no words', {}, { refused: 'no words' }],
  ['an empty text', { words: [''] }, { refused: 'no words' }],
  ['only signs', { words: ['"" ( * ) - ^ : { } \' \\ + ~ ; --', '\u0000'] }, { refused: 'no words' }],
  ['more words than a question has', { words: [Array.from({ length: 51 }, (_, n) => `w${n}`).join(' ')] }, { refused: 'too many words' }],
  ['a page', { words: [Array.from({ length: 20_000 }, (_, n) => `w${n}`).join(' ')] }, { refused: 'too many words' }],
  ['very many wordings', { words: Array.from({ length: 20_000 }, (_, n) => Array.from({ length: 50 }, (_, m) => `word${n}x${m}`).join(' ')) }, { refused: 'too many words' }],
  ['a page written without spaces', { words: ['\u6771'.repeat(100_000)] }, { refused: 'too many words' }],
  ['a filter that nobody knows', { words: ['audit'], autor: 'Ines' }, { refused: 'no such filter', about: 'autor' }],
  ['a filter named as a part of every object', { words: ['audit'], constructor: 'Ines' }, { refused: 'no such filter', about: 'constructor' }],
  ['30 February', { words: ['audit'], day: '2026-02-30' }, { refused: 'no such value', about: 'day' }],
  ['a moment without a zone', { words: ['audit'], from: '2026-12-11T10:00:00' }, { refused: 'no such value', about: 'from' }],
  ['a filter that is no text', { words: ['audit'], source: 7 }, { refused: 'no such value', about: 'source' }],
  ['no results', { words: ['audit'], limit: 0 }, { refused: 'no such limit' }],
] as [string, object, object][]) {
  test(`a question with ${what} is refused in its own words`, async () => {
    const { kestrel, bring } = await open();
    await bring(user('one', 'The audit.'));
    const { lines, ...said } = (await kestrel.ask('Halden', asked)).said as Found;
    assert.deepEqual([said, lines.length], [{ area: 'Halden', ...refused }, 1]);
  });
}

const TYPED = [
  '"audit"', '"audit', 'audit"', '(audit', 'audit)', 'audit*', '*audit', '-audit', 'audit OR', 'OR audit', 'NOT audit', 'audit AND', 'NEAR(audit)', 'NEAR audit', 'text:audit', 'text : audit', '{text about}: audit', '^audit', 'audit + 2', "audit'; drop table things; --",
  'audit\u0000', '\ue000source audit', '\ue000', 'audit \ud83d', '\ud83d\ude80 audit', '\u6771\u4eac audit', '\u6771', '\u0e15\u0e39\u0e49', 'e\u0301', '\u0301', '\u200d', '\u{1f468}\u200d\u{1f469}', '\u{10ffff}', '\u{1e900}', 'a'.repeat(100_000), 'audit '.repeat(17_000), '\u6771'.repeat(100_000), '\ud83d\ude80'.repeat(50_000), '"'.repeat(100_000), `${'a'.repeat(60)}ing`, '%', '_', '?1', ':a', '$a', '@a',
];
test('whatever a person types gets an answer or a refusal, and never ends the reader', async () => {
  const { bring, kestrel, find } = await open();
  await bring(user('one', 'The audit, text and about, or near and not. \ue000source \u6771\u4eac \u{1e900}'));
  for (const typed of TYPED) {
    const said = await find(typed);
    assert.ok(said.refused === 'no words' || said.refused === 'too many words' && typed.length > 60 || said.looked === 'through', `${typed.slice(0, 30)}: ${JSON.stringify(said)}`);
    if (typed.length < 60 && typed.includes('audit') && !/OR|AND|NOT|NEAR|drop|2|:|source|\ud83d/.test(typed)) assert.deepEqual(ids(said), ['one'], typed);
  }
  assert.deepEqual([kestrel.log, kestrel.life.filter((one) => one.startsWith('reader'))], [[], ['reader Halden started']]);
});

test('letters written without spaces are found where they stand side by side', async () => {
  const { bring, find } = await open();
  await bring(user('one', '\u6771\u4eac\u30bf\u30ef\u30fc'), user('two', '\u4eac\u6771'));
  assert.deepEqual([ids(await find('\u6771\u4eac')), ids(await find('\u4eac')).toSorted()], [['one'], ['one', 'two']]);
});

test('what the person said in Polish is found with other endings, and with marks or without', async () => {
  const { bring, find } = await open();
  await bring(...SAID.map(({ id, text }) => user(id, text)));
  for (const { id, asked } of SAID) for (const one of asked) assert.deepEqual(ids(await find(one)), [id], one);
});

test('a question typed whole finds its message, and names the little words that it did not look for', async () => {
  const { bring, find } = await open();
  await bring(...SAID.map(({ id, text }) => user(id, text)), user('pilot', 'The pilot store opens on 7 January, after the audit.'));
  for (const { asked, id, little } of [...WHOLE_QUESTIONS, { asked: 'When does the pilot store open?', id: 'pilot', little: ['When', 'does', 'the'] }, { asked: 'how many pilot stores and how much audit', id: 'pilot', little: ['how', 'many', 'and', 'much'] }]) {
    const found = await find(asked);
    assert.deepEqual([ids(found), notLookedFor(found)], [[id], little], asked);
  }
});

test('a question with not finds what is approved too, and says that it did not look for that word', async () => {
  const { bring, find } = await open();
  await bring(user('not', 'The refund form is not approved.'), user('yes', 'The refund form is approved.'));
  const found = await find('refund form not approved');
  assert.deepEqual([ids(found).toSorted(), notLookedFor(found)], [['not', 'yes'], ['not']]);
});

test('little words count when the wording has no others, or when each is asked for by itself', async () => {
  const { bring, find } = await open();
  await bring(user('one', 'To be or not to be.'), user('two', 'Not the audit.'), user('three', 'The audit.'));
  const found = await find('to be or not');
  assert.deepEqual([ids(found), notLookedFor(found)], [['one'], []]);
  assert.deepEqual(ids(await find(['not', 'audit'])), ['two']);
});

test('a word in very many texts is weighed only in the latest of them, and is named', async () => {
  const { world, bring, find } = await open(40);
  const many = Array.from({ length: 41 }, (_, n) => user(`${n}`, n ? 'Order.' : 'Order of the forklift.', { place: `${n}`, said: new Date(Date.parse('2025-12-15T00:00:00Z') + n * 9 * 24 * 60 * 60_000).toISOString() }));
  await bring(...many);
  // They lie in as many weeks, and after some steps in a row the index lets others have the disk.
  await world.pass(30);
  const found = await find('order', { limit: 50 });
  assert.deepEqual([common(found), found.results.length, found.results.some((one) => one.id.outside === '0')], [['order'], 40, false]);
  const both = await find(['order', 'forklift']);
  assert.deepEqual([ids(both), common(both)], [['0'], []]);
});

test('from a moment to a moment, both edges count to the millisecond, also far from UTC and with whole days between', async () => {
  const { bring, find } = await open();
  const said = ['2026-12-08T21:59:59.999Z', '2026-12-08T22:00:00.000Z', '2026-12-10T12:00:00.000Z', '2026-12-12T09:59:59.999Z', '2026-12-12T10:00:00.001Z'];
  await bring(...said.map((at, n) => user(`${n}`, 'The audit.', { said: at })));
  const all = async (filters: object) => ids(await find('audit', filters)).toSorted();
  assert.deepEqual(await all({ from: '2026-12-09T12:00:00+14:00', to: '2026-12-13T00:00:00+14:00' }), ['1', '2', '3']);
  assert.deepEqual(await all({ from: '2026-12-09T12:00:00+14:00', to: '2026-12-09T13:00:00+14:00' }), ['1']);
});
