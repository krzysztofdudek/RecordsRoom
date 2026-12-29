import assert from 'node:assert/strict';
import test from 'node:test';
import { ATTACHMENTS, LINES, type Form } from '../../src/both/conversations/domain/claude-forms.ts';
import { holdsOf, lineOf as readLine } from '../../src/both/conversations/offers.ts';

type Fields = Record<string, unknown>;
const holds = (line: unknown) => holdsOf('claude-code', typeof line === 'string' ? line : JSON.stringify(line))!;
const AT = '2026-12-15T08:30:00.000Z';
const from = (type: string, content: unknown, message: Fields = {}, more: Fields = {}) => ({ type, uuid: 'line-1', timestamp: AT, sessionId: 'returns', cwd: '/work/returns', message: { role: type, content, ...message }, ...more });
const user = (content: unknown, more: Fields = {}) => from('user', content, {}, more);
const agent = (content: unknown, message: Fields = {}) => from('assistant', content, { id: 'answer-1', model: 'one', ...message });
const attached = (attachment: Fields) => ({ type: 'attachment', uuid: 'line-1', timestamp: AT, sessionId: 'returns', attachment });
const words = { type: 'text', text: 'The pilot starts on Monday.' };
const picture = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } };
const document = { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' } };
const call = { type: 'tool_use', id: 'call-1', name: 'Bash', input: { command: 'ls shelves' } };
const file = { type: 'file', filename: 'shelves.md', content: { type: 'text', file: { filePath: 'shelves.md', content: 'Three shelves.' } } };
const result = (content: unknown, more: Fields = {}) => ({ type: 'tool_result', tool_use_id: 'call-1', content, ...more });

const KNOWN: [string, unknown, ...[string, string?][]][] = [
  ['words that somebody typed', user('When does the pilot start?'), ['words', 'line-1']],
  ['words in two blocks', user([words, words]), ['words', 'line-1']],
  ['words of the agent, and usage', agent([words], { usage: { input_tokens: 7 } }), ['words', 'line-1'], ['usage', 'answer-1']],
  ['words typed while the agent was busy', attached({ type: 'queued_command', prompt: 'And the shelves?', commandMode: 'prompt' }), ['words', 'line-1']],
  ['words that wait to be sent', { type: 'queue-operation', operation: 'enqueue', timestamp: AT, sessionId: 'returns', content: 'And the shelves?' }, ['words']],
  ['words that were typed last', { type: 'last-prompt', lastPrompt: 'And the shelves?', leafUuid: 'line-1', sessionId: 'returns' }, ['words']],
  ['words that no longer wait', { type: 'queue-operation', operation: 'dequeue', timestamp: AT, sessionId: 'returns' }],
  ['words typed behind a command of the program', { type: 'system', subtype: 'local_command', content: '/rename returns', uuid: 'line-1' }, ['words', 'line-1']],
  ['the name that somebody gave a conversation', { type: 'custom-title', customTitle: 'Returns', sessionId: 'returns' }, ['words']],
  ['a command', agent([call]), ['command', 'call-1']],
  ['a command that has just begun', { type: 'call-started', toolUseId: 'call-1', name: 'Bash', input: {}, timestamp: AT }, ['command', 'call-1']],
  ['a result', user([result('three shelves')], { toolUseResult: { stdout: 'three shelves' } }), ['result', 'call-1']],
  ['a result in blocks', user([result([words, { type: 'tool_reference', tool_name: 'Read' }])]), ['result', 'call-1']],
  ['a picture that a tool took', user([result([picture])]), ['result', 'call-1'], ['picture taken', 'call-1']],
  ['a document that a tool read', user([result([document])]), ['result', 'call-1']],
  ['a picture that the person gave', user([picture, words]), ['picture given', 'line-1'], ['words', 'line-1']],
  ['a picture given while the agent was busy', attached({ type: 'queued_command', prompt: [picture, words] }), ['picture given', 'line-1'], ['words', 'line-1']],
  ['a document that the person gave', user([document, words]), ['document given', 'line-1'], ['words', 'line-1']],
  ['thinking', agent([{ type: 'thinking', thinking: 'First the audit.', signature: 'c2lnbg==' }]), ['thinking', 'line-1']],
  ['thinking that is not shown', agent([{ type: 'redacted_thinking', data: 'c2lnbg==' }]), ['thinking', 'line-1']],
  ['the usage of a conversation', { type: 'cost-state', sessionId: 'returns', totalCostUSD: 1 }, ['usage']],
  ['a request that says a command and its result again', { type: 'api-request-blob', hash: 'ab', sessionId: 'returns', message: { role: 'user', content: [call, result('three shelves')] } }, ['command', 'call-1'], ['result', 'call-1']],
  ['the tools of a request', { type: 'api-request-blob', hash: 'ab', message: { role: 'system', content: [{ type: 'tool_addition', tool: {} }, { type: 'tool_removal', tool: {} }] } }],
  ['a note of the program', { type: 'mode', mode: 'plan', sessionId: 'returns' }],
  ['a note of the system', { type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted', uuid: 'line-1', timestamp: AT }],
  ['a file that was named in a question', attached(file), ['document given', 'line-1']],
];
for (const [what, line, ...parts] of KNOWN) {
  test(`a line of Claude Code is known: ${what}`, () => {
    assert.deepEqual(holds(line), { parts: parts.map(([is, id]) => id === undefined ? { is } : { is, id }) });
  });
}

test('a prompt that begins with the line of a program is a program\'s, an answer never, and one that speaks of it later is still nobody\'s', () => {
  const BY = '[from a program: nightly check]\nAre all shelves counted?';
  const whoIn = (line: unknown) => readLine('claude-code', JSON.stringify(line))!.said.map(({ who }) => who);
  assert.deepEqual([whoIn(user(BY)), whoIn(user([{ type: 'text', text: BY }, words])), whoIn(agent([{ type: 'text', text: BY }])), whoIn(user(`What is this?\n${BY}`))], [['a program'], ['a program', 'a program'], ['an agent'], ['nobody knows who']]);
});

const STRANGE: [string, unknown, ...[string, string?][]][] = [
  ['half a line', JSON.stringify(user('When does the pilot start?')).slice(0, 60)],
  ['no JSON', 'After the audit.'],
  ['nothing', ''],
  ['JSON that is no object', [user('When?')]],
  ['null', null],
  ['no type', { ...user('When?'), type: undefined }, ['words', 'line-1']],
  ['a type that is no text', { ...user('When?'), type: 7 }, ['words', 'line-1']],
  ['a type nobody knows', from('person', 'When?'), ['words', 'line-1']],
  ['a type with the name of something else', { type: 'constructor' }],
  ['a message that is only text', { ...user(''), message: 'When?' }],
  ['no message', { type: 'user', uuid: 'line-1' }],
  ['a message without content', user(undefined)],
  ['content that is an object', user({ text: 'When?' })],
  ['an id that is a number', { ...user('When?'), uuid: 7 }, ['words']],
  ['a block nobody knows, beside one that is known', agent([{ type: 'voice', data: 'c2lnbg==' }, call]), ['command', 'call-1']],
  ['a block that is no object', user(['When?', null])],
  ['words that are no text', user([{ type: 'text', text: ['When?'] }]), ['words', 'line-1']],
  ['thinking that is no text', agent([{ type: 'thinking', thinking: 7 }]), ['thinking', 'line-1']],
  ['a command without an id', agent([{ ...call, id: undefined }]), ['command']],
  ['a command whose input is a text', agent([{ ...call, input: 'ls' }]), ['command', 'call-1']],
  ['a result of no command', user([result('three', { tool_use_id: undefined })]), ['result']],
  ['a result that is an object', user([result({ shelves: 3 })]), ['result', 'call-1']],
  ['a result with a block nobody knows', user([result([{ type: 'voice' }, picture])]), ['result', 'call-1'], ['picture taken', 'call-1']],
  ['a picture without a source', user([{ type: 'image', url: 'shelf.png' }]), ['picture given', 'line-1']],
  ['usage that is a number', agent([words], { usage: 7 }), ['words', 'line-1'], ['usage', 'answer-1']],
  ['an attachment nobody knows', attached({ type: 'voice_note', words: 'When?' })],
  ['an attachment without an id', { ...attached({ type: 'date' }), uuid: undefined }],
  ['a file without what stands in it', attached({ type: 'file', content: { type: 'image' } }), ['document given', 'line-1']],
  ['a line with a field that nobody knows', user('When?', { shelf: { deep: [1] } }), ['words', 'line-1']],
  ['words that wait under another name', { type: 'queue-operation', operation: 'enqueue', words: 'When?' }],
  ['something else that waits', { type: 'queue-operation', operation: 'voice', data: 'c2lnbg==' }],
  ['words that were typed last under another name', { type: 'last-prompt', prompt: 'When?' }, ['words']],
  ['a note of the system with blocks', { type: 'system', subtype: 'informational', content: [words] }],
  ['a result whose text is an object', user([result([{ type: 'text', text: { a: 1 } }])]), ['result', 'call-1']],
  ['a result whose picture has no source', user([result([{ type: 'image', url: 'shelf.png' }])]), ['result', 'call-1'], ['picture taken', 'call-1']],
  ['a picture that lies elsewhere', user([{ type: 'image', source: { type: 'url', url: 'shelf.png' } }]), ['picture given', 'line-1']],
  ['a picture that an agent gave', agent([picture]), ['picture given', 'line-1']],
  ['a message of somebody else', { ...user('When?'), message: { role: 'person', content: 'When?' } }, ['words', 'line-1']],
  ['a kind that cannot be made into a text', { type: 'system', subtype: { toString: 1 }, operation: { toString: 1 } }],
  ['a note of the system that nobody knows', { type: 'system', subtype: 'voice' }],
  ['words that wait and are a number', { type: 'queue-operation', operation: 'enqueue', content: 7 }],
  ['a command that has begun without an id', { type: 'call-started', name: 'Bash' }, ['command']],
];
for (const [what, line, ...parts] of STRANGE) {
  test(`a line of Claude Code is strange, and what is known in it is known: ${what}`, () => {
    assert.deepEqual(holds(line), { parts: parts.map(([is, id]) => id === undefined ? { is } : { is, id }), strange: true });
  });
}

test('a line of a source that is not read yet holds nothing that is known', () => {
  assert.equal(holdsOf('cursor', JSON.stringify(user('When?'))), undefined);
});

test('a line with very many blocks, or very deep ones, is read all the same', () => {
  const many = 200_000;
  assert.equal(holds(agent(Array.from({ length: many / 10 }, (_, at) => ({ ...call, id: `call-${at}` })))).parts.length, many / 10);
  assert.deepEqual(holds(`${'['.repeat(many)}${']'.repeat(many)}`), { parts: [], strange: true });
});

test('a line of more than 4 million characters is strange and is not looked through', () => {
  const at = (length: number) => JSON.stringify(user('x'.repeat(length)));
  const most = 4 * 1024 * 1024;
  const spare = at(0).length;
  assert.deepEqual([holds(at(most - spare)).parts.length, holds(at(most - spare + 1))], [1, { parts: [], strange: true }]);
});

/** Something of each type that a field may have. */
const SOME: Record<string, unknown> = { s: 'shelf', n: 7, b: true, o: {}, a: [], 0: null };
const lineOf = (form: Form, more: Fields) => ({ ...Object.fromEntries([...form].map(([name, { types }]) => [name, SOME[types[0]!]])), ...more });
const answer = { id: 'answer-1', type: 'message', role: 'assistant', content: [words, call, { type: 'thinking', thinking: 'First the audit.' }], usage: { input_tokens: 7 } };
const question = { role: 'user', content: [words, picture, document, result([words, picture, document, { type: 'tool_reference', tool_name: 'Read' }])] };
const WHOLE: Record<string, Fields> = { assistant: { message: answer }, user: { message: question }, 'api-request-blob': { message: question }, attachment: { attachment: { type: 'date' } } };
/** One line of each kind there is, with each of its fields. */
const ALL: [string, Fields][] = [
  ...[...LINES].map(([kind, form]): [string, Fields] => {
    const [type, more] = `${kind}`.split('/');
    return [`${kind}`, lineOf(form, { type, ...type === 'system' ? { subtype: more } : more ? { operation: more } : {}, ...WHOLE[`${kind}`] })];
  }),
  ...[...ATTACHMENTS].map(([type, form]): [string, Fields] => [`attachment/${type}`, attached(lineOf(form, { type, ...type === 'file' ? file : {}, ...type === 'queued_command' ? { prompt: [words, picture] } : {} }))]),
];
/** Where a line holds more than the program's own: each of these is looked into. */
const INTO = new Set(['message', 'attachment', 'content', 'prompt', 'source', 'file', 'usage']);
/** The line again and again, each time with one of its parts changed. */
function* changed(said: unknown, change: (fields: Fields, name: string) => Fields): Generator<[string, unknown]> {
  if (Array.isArray(said)) for (const [at, one] of said.entries()) for (const [name, other] of changed(one, change)) yield [name, said.with(at, other)];
  else if (typeof said === 'object' && said !== null) {
    for (const [name, value] of Object.entries(said)) {
      yield [name, change(said as Fields, name)];
      if (INTO.has(name)) for (const [inner, other] of changed(value, change)) yield [`${name}.${inner}`, { ...said, [name]: other }];
    }
  }
}
for (const [kind, line] of ALL) {
  test(`a line of Claude Code is strange as soon as one part of it is: ${kind}`, () => {
    assert.equal(holds(line).strange, undefined);
    for (const [name, other] of changed(line, ({ ...fields }, one) => { const { [one]: value, ...rest } = fields; return { ...rest, voice: value }; })) assert.equal(holds(other).strange, true, `${name} has another name`);
    for (const [name, other] of changed(line, (fields, one) => ({ ...fields, [one]: typeof fields[one] === 'number' ? 'seven' : 7 }))) assert.equal(holds(other).strange, true, `${name} has another type`);
  });
}

const system = (subtype: string, more: Fields) => ({ type: 'system', subtype, uuid: 'line-1', timestamp: AT, sessionId: 'returns', ...more });
const read = (line: unknown) => readLine('claude-code', JSON.stringify(line))!;
const SILENT: [string, unknown][] = [
  ['something that waits to be sent and has no words', { type: 'queue-operation', operation: 'enqueue', timestamp: AT, sessionId: 'returns' }],
  ['the mode of permissions', { type: 'permission-mode', permissionMode: 'auto', sessionId: 'returns' }],
  ['a link to a pull request', { type: 'pr-link', sessionId: 'returns', prNumber: 7, prUrl: 'https://example.com/pull/7', prRepository: 'shop/shelves', timestamp: AT }],
  ['a bridge', { type: 'bridge-session', sessionId: 'returns', bridgeSessionId: '', lastSequenceNum: 7, noHistoryBackfill: true }],
  ['the files that were kept', { type: 'file-history-snapshot', messageId: 'line-1', isSnapshotUpdate: false, snapshot: { trackedFileBackups: { 'shelf plan.md': { version: 1, realParentDir: 'the quay' } } } }],
  ['one file that was kept', { type: 'file-history-delta', messageId: 'line-1', snapshotMessageId: 'line-2', timestamp: AT, trackingPath: 'shelf plan.md', backup: { version: 1 } }],
  ['how long a turn took', system('turn_duration', { durationMs: 7, messageCount: 2, sessionKind: 'bg', isMeta: false })],
  ['a note on what a command printed', attached({ type: 'bash_output_audience_note', toolUseID: 'call-1' })],
  ['a skill that was named', attached({ type: 'skill_mention', skillName: 'audit' })],
  ['a list of tasks with nothing in it', attached({ type: 'task_reminder', content: [], itemCount: 0 })],
  ['a frame without a name', { type: 'frame-link', sessionId: 'returns', artifactCount: 1, timestamp: AT }],
];
for (const [what, line] of SILENT) {
  test(`a line of an older Claude Code with no word in it is known: ${what}`, () => {
    const { holds: held, said, unread } = read(line);
    assert.deepEqual([held, said, unread], [{ parts: [] }, [], undefined]);
  });
}

const task = { id: '1', subject: 'Count the shelves', description: 'All three of them.', activeForm: 'Counting the shelves', status: 'pending', blocks: [], blockedBy: [] };
const SPOKEN: [string, unknown, string, string][] = [
  ['the name of a frame', { type: 'frame-link', sessionId: 'returns', artifactCount: 1, timestamp: AT, title: 'The shelf plan' }, 'a program', 'The shelf plan'],
  ['what happened while somebody was away', system('away_summary', { content: 'The audit is done.', sessionKind: 'bg' }), 'an agent', 'The audit is done.'],
  ['the list of tasks', attached({ type: 'task_reminder', content: [task], itemCount: 1 }), 'an agent', 'Count the shelves\nAll three of them.\nCounting the shelves'],
  ['a result of any shape', attached({ type: 'structured_output', toolUseID: 'call-1', data: { found: [{ name: 'The quay', ids: ['one'] }], count: 3, done: true } }), 'an agent', 'The quay\none'],
];
for (const [what, line, who, text] of SPOKEN) {
  test(`words of a program or an agent in a line of Claude Code are searched as theirs: ${what}`, () => {
    const { holds: held, said, unread } = read(line);
    assert.deepEqual([held.strange, said, unread], [undefined, [{ who, text }], undefined]);
  });
}

const usage = (more: Fields) => agent([], { usage: { input_tokens: 7 }, ...more });
test('a new field of a known line makes it strange, and counts as not read only where words can stand in it', () => {
  for (const [value, unread] of [['v2', undefined], [7, undefined], ['After the audit.', true], [{ deep: ['After the audit.'] }, true]] as const) {
    for (const line of [{ ...usage({}), dreams: value }, usage({ dreams: value }), attached({ type: 'date', dreams: value })]) {
      const found = read(line);
      assert.deepEqual([found.holds.strange, found.unread], [true, unread], JSON.stringify(line));
    }
  }
});

test('a task that waits for another one is strange, for what stands there was never seen', () => {
  const found = read(attached({ type: 'task_reminder', content: [{ ...task, blocks: ['2'] }], itemCount: 1 }));
  assert.equal(found.holds.strange, true);
});

const frame = { type: 'frame-link', sessionId: 'returns', artifactCount: 1, timestamp: AT, title: 'The shelf plan' };
test('words beside an unknown field are searched, and the line counts as not read all the same', () => {
  const lines: [unknown, string][] = [
    [{ ...frame, note: 'After the audit.' }, 'The shelf plan'],
    [system('away_summary', { content: 'The audit is done.', note: 'After the audit.' }), 'The audit is done.'],
    [attached({ type: 'task_reminder', content: [{ ...task, note: 'After the audit.' }], itemCount: 1 }), 'Count the shelves\nAll three of them.\nCounting the shelves'],
    [attached({ type: 'task_reminder', content: [{ ...task, blocks: ['After the audit.'] }], itemCount: 1 }), 'Count the shelves\nAll three of them.\nCounting the shelves'],
  ];
  for (const [line, text] of lines) {
    const { said, unread } = read(line);
    assert.deepEqual([said.map((one) => one.text), unread], [[text], true], JSON.stringify(line));
  }
});

test('what a task did since it was last asked is the agent\'s', () => {
  const found = read(attached({ type: 'task_status', taskId: 't', status: 'running', deltaSummary: 'Two shelves are counted.' }));
  assert.deepEqual([found.said, found.unread], [[{ who: 'an agent', text: 'Two shelves are counted.' }], undefined]);
});

test('words in the name of a field are words', () => {
  for (const line of [{ ...usage({}), 'after the audit': 1 }, usage({ dreams: { 'after the audit': true } }), usage({ dreams: [{ 'after the audit': 1 }] })]) {
    assert.equal(read(line).unread, true, JSON.stringify(line));
  }
  const result = read(attached({ type: 'structured_output', toolUseID: 'call-1', data: { shelves: { 'the top one': 'full' } } }));
  assert.deepEqual(result.said.map(({ text }) => text), ['the top one\nfull']);
});

const found = (line: unknown) => {
  const { said, unread } = read(line);
  return [said.map(({ who, text }) => [who, text]), unread];
};
const noted = (type: string, more: Fields) => ({ type, sessionId: 'returns', timestamp: AT, ...more });

test('a kind of line or attachment with no words counts as read, and as not read when a longer text stands in it', () => {
  for (const line of [noted('relocated', { to: '/work/shelves', count: 2 }), noted('artifact-made', { id: 'one' }), system('bridge_status', {}), attached({ type: 'diagnostics', files: [] })]) assert.deepEqual(found(line), [[], undefined], JSON.stringify(line));
  for (const line of [noted('relocated', { why: 'After the audit.' }), system('bridge_status', { content: 'After the audit.' }), attached({ type: 'date_change', note: 'After the audit.' })]) assert.deepEqual(found(line), [[], true], JSON.stringify(line));
});

test('what a helper found, what it was called and what a schedule sent are searched as an agent\'s or a program\'s', () => {
  assert.deepEqual(found(noted('result', { key: 'k', result: { note: 'Three shelves.' } })), [[['an agent', 'Three shelves.']], undefined]);
  assert.deepEqual(found(noted('started', { label: 'count the shelves' })), [[['a program', 'count the shelves']], undefined]);
  assert.deepEqual(found(system('scheduled_task_fire', { content: 'Count them.', prompt: 'Count them.' })), [[['a program', 'Count them.']], undefined]);
});

test('an attached text file is searched as the file\'s words, and counts as not read where the line does not show it', () => {
  const rendered = [{ type: 'user', content: 'Three shelves.' }];
  assert.deepEqual(found({ ...attached(file), rendered }), [[["the file's words", 'Three shelves.']], undefined]);
  assert.deepEqual(found({ ...attached({ ...file, content: { type: 'pdf', file: {} } }), rendered }), [[], true]);
  assert.deepEqual(found(attached(file)), [[], true]);
});
