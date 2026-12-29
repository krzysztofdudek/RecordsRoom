import assert from 'node:assert/strict';
import test from 'node:test';
import { holdsOf, lineOf, rowText, tellsOf } from '../../src/both/conversations/offers.ts';

type Fields = Record<string, unknown>;
const AT = '2026-12-15T08:30:00.000Z';
const row = (table: string, kept: Fields, columns: Fields = {}) => rowText({ id: `${table}/a`, row: { run_id: 'run-1', created_at: AT, updated_at: AT, payload_json: JSON.stringify({ id: 'a', ...kept }), ...columns } });
const message = (more: Fields = {}, columns: Fields = {}) => row('messages', { role: 'user', text: 'When does the pilot start?', createdBy: 'user', creationSource: 'web', attachments: [], ...more }, columns);
const entry = (type: string, more: Fields = {}, columns: Fields = {}) => row('turn_items', { type, status: 'completed', threadId: 'one', updatedAt: AT, ...more }, columns);
const saidIn = (text: string) => lineOf('t3', text)!.said.map(({ who, name, text: words }) => name === undefined ? [who, words] : [who, words, name]);
const whoIn = (text: string) => [...new Set(saidIn(text).map(([who]) => who))];

const ONLY_ATTACHED = '[User attached one or more files without additional text. Respond using the conversation context and the attached files.]';
/** Each way in which a message can come to stand under the person's role. */
const WRITERS: [string, Fields, Fields, ...string[]][] = [
  ['typed in the browser', {}, {}, 'the person, typed or pasted'],
  ['typed on the telephone', { creationSource: 'mobile' }, {}, 'the person, typed or pasted'],
  ['an agent through the tools of T3', { createdBy: 'agent', creationSource: 'mcp', senderThreadId: 'two' }, {}, 'an agent'],
  ['the order of an agent to its helper', { createdBy: 'agent', creationSource: 'provider' }, {}, 'an agent'],
  ['T3 itself', { createdBy: 'system', creationSource: 'server' }, {}, 'a program'],
  ['a copy of a thread from another computer, whoever wrote it there', { creationSource: 'server' }, { run_id: null }, 'nobody knows who'],
  ['no turn, though it says the browser', {}, { run_id: null }, 'nobody knows who'],
  ['a schedule, in the name of the person', { scheduledTaskId: 'nightly' }, {}, 'a program'],
  ['a conversation that T3 makes shorter while nobody is there', { idleCompaction: 'yes' }, {}, 'a program'],
  ['a notice in the name of the person', { notification: { kind: 'done' } }, {}, 'a program'],
  ['the end of work that was handed on', { delegatedCompletion: { taskId: 'x' } }, {}, 'a program'],
  ['another thread, in the name of the person', { senderThreadId: 'two' }, {}, 'nobody knows who'],
  ['a script of an agent', { workflowScript: true }, {}, 'nobody knows who'],
  ['the agent\'s program', { creationSource: 'provider' }, {}, 'nobody knows who'],
  ['the server of T3, inside a turn', { creationSource: 'server' }, {}, 'nobody knows who'],
  ['a program that says so, through the browser', { text: '[from a program: nightly check]\nAre all shelves counted?' }, {}, 'a program'],
  ['a program that says so, whatever T3 says', { text: '[from a program: nightly check]\nAre all shelves counted?', createdBy: 'agent', creationSource: 'mcp' }, {}, 'a program'],
  ['the person, who speaks of such a line further on', { text: 'What is this?\n[from a program: nightly check]' }, {}, 'the person, typed or pasted'],
  ['an unknown way', { creationSource: 'spoken' }, {}, 'nobody knows who'],
  ['an unknown writer', { createdBy: 'robot' }, {}, 'nobody knows who'],
  ['the text of a guest, sent on without a word of who it was', { text: 'Message from guest Tom, sent by the owner:\n\nWhen?' }, {}, 'nobody knows who'],
  ['a file and no word, for which T3 writes a sentence', { text: ONLY_ATTACHED, attachments: [{ type: 'image' }] }, {}],
  ['the same with more effort', { text: `Ultrathink:\n${ONLY_ATTACHED}`, attachments: [{ type: 'image' }] }, {}],
  ['the person, who asks about that sentence', { text: `What is this? ${ONLY_ATTACHED}` }, {}, 'the person, typed or pasted'],
  ['the button to continue', { text: 'Continue where you left off.' }, {}, 'a program'],
  ['the button to continue, as T3 keeps it now', { text: '', notification: { source: { kind: 'system' } } }, {}],
  ['T3, which goes on when a limit is over', { text: 'Continue where you left off.', createdBy: 'agent', creationSource: 'server' }, {}, 'a program'],
  ['the person, who says it in other words', { text: 'Continue where you left off, but leave the lamps.' }, {}, 'the person, typed or pasted'],
  ['the questions and answers of a box once more', { id: 'async-answer:ask', text: 'Which week?\nThe second.' }, {}],
  ['the same of an agent', { id: 'async-answer:ask', text: 'Which week?\nThe second.', createdBy: 'agent', creationSource: 'mcp' }, {}],
  ['a plan of an agent', { text: 'PLEASE IMPLEMENT THIS PLAN:\n# First the audit' }, {}, 'an agent'],
  ['a plan of an agent in a copy', { text: 'PLEASE IMPLEMENT THIS PLAN:\n# First the audit', creationSource: 'server' }, { run_id: null }, 'nobody knows who'],
  ['the person, beside a yes or a no', { id: 'approval-feedback:ask', creationSource: 'server' }, {}, 'the person, typed or pasted'],
  ['the same without a turn', { id: 'approval-feedback:ask', creationSource: 'server' }, { run_id: null }, 'nobody knows who'],
];
for (const [what, more, columns, ...who] of WRITERS) {
  test(`a message under the person's role, ${what}: ${who.join() || 'says nothing'}`, () => {
    assert.deepEqual(whoIn(message(more, columns)), who);
  });
}

test('what T3 wrote around the words is not in them, and a file without a word is still there', () => {
  assert.deepEqual(saidIn(message({ text: 'PLEASE IMPLEMENT THIS PLAN:\n# First the audit' })), [['an agent', '# First the audit']]);
  assert.deepEqual(holdsOf('t3', message({ text: ONLY_ATTACHED, attachments: [{ type: 'image' }] })), { parts: [{ is: 'picture given', id: 'a' }] });
  const records = [{ kind: 'preview-annotation', id: 'x', comment: 'This lamp is dim.' }];
  assert.deepEqual(saidIn(message({ text: 'PLEASE IMPLEMENT THIS PLAN:\n# First the audit', context: { version: 1, records } })).at(-1), ['the person, typed or pasted', 'This lamp is dim.']);
});

test('what a guest wrote is another person\'s, by name', () => {
  assert.deepEqual(saidIn(message({ text: 'Message from guest Tom, sent by the owner:\n\nWhen?', context: { guest: { name: 'Tom', text: 'When?' } } })), [['another person', 'When?', 'Tom']]);
});

const LINK = (query: string) => `[the agent](t3-citation:one/answer?${query})`;
test('of a quotation the passage is the agent\'s, and its comment and what stands beside it the person\'s, with each sign as it was written', () => {
  const text = `${LINK('text=It+starts+on+Monday%2C+I+think.&comment=Too+early+%2B+cold')} So move it. ${LINK('text=Three+shelves')}`;
  assert.deepEqual(saidIn(message({ text })), [['an agent', 'It starts on Monday, I think.'], ['an agent', 'Three shelves'], ['the person, typed or pasted', 'Too early + cold'], ['the person, typed or pasted', 'So move it.']]);
});
test('a quotation in a copy, or in the message of an agent, makes nothing in it the person\'s', () => {
  const text = `${LINK('text=Monday&comment=Too+early')} Move it.`;
  assert.deepEqual([whoIn(message({ text, creationSource: 'server' }, { run_id: null })), whoIn(message({ text, createdBy: 'agent' }))], [['nobody knows who'], ['an agent']]);
});
test('a quotation of a form that nobody knows makes the text nobody\'s, and the row strange', () => {
  for (const query of ['said=Monday', 'text=a&text=b', 'text=a&comment=b&comment=c', '']) {
    const text = message({ text: `${LINK(query)} Move it.` });
    assert.deepEqual([whoIn(text), holdsOf('t3', text)!.strange], [['nobody knows who'], true], query);
  }
});
test('what the person wrote beside a page or a piece of code is found, though it stands outside the text', () => {
  const records = [{ kind: 'preview-annotation', id: 'x', comment: 'This lamp is dim.' }, { kind: 'review-comment', id: 'y', text: 'Name it shelf.' }, { kind: 'terminal', id: 'z', text: 'ls shelves' }];
  assert.deepEqual(saidIn(message({ text: 'Mend both.', context: { version: 1, records } })), [['the person, typed or pasted', 'Mend both.'], ['the person, typed or pasted', 'This lamp is dim.'], ['the person, typed or pasted', 'Name it shelf.']]);
});

const box = (more: Fields = {}, columns: Fields = {}) => entry('user_input_request', { questions: [{ id: 'when', question: 'Which week?', options: [{ label: 'The last', description: 'before the holidays' }] }], questionAnswer: { answers: { 'Which week?': ['The second.'] } }, ...more }, columns);
test('the questions of a box are the agent\'s and the answer the person\'s, unless T3 says that an agent gave it or it belongs to no turn', () => {
  assert.deepEqual(saidIn(box()), [['an agent', 'Which week?\nThe last: before the holidays'], ['the person, answering', 'The second.']]);
  assert.deepEqual(saidIn(box({ answeredBy: { threadId: 'two' } })).at(-1), ['an agent', 'The second.']);
  assert.deepEqual(saidIn(box({}, { run_id: null })).at(-1), ['nobody knows who', 'The second.']);
  // What the message that repeats the answer says of it.
  for (const [createdBy, creationSource, who] of [['user', 'web', 'the person, answering'], ['user', 'mobile', 'the person, answering'], ['user', 'server', 'nobody knows who'], ['agent', 'mcp', 'an agent'], ['system', 'web', 'nobody knows who']]) {
    const { id, row: its } = JSON.parse(box()) as { id: string; row: Fields };
    assert.deepEqual(saidIn(rowText({ id, row: its, answered: { createdBy, creationSource } })).at(-1), [who, 'The second.'], `${createdBy} ${creationSource}`);
  }
  assert.deepEqual(saidIn(box({ questionAnswer: null })), [['an agent', 'Which week?\nThe last: before the holidays']]);
});

test('an entry that repeats a message says nothing, and one of a tool has its command and its result', () => {
  assert.deepEqual([saidIn(entry('user_message', { messageId: 'a', text: 'When?', createdBy: 'user', creationSource: 'web' })), saidIn(entry('assistant_message', { messageId: 'a', text: 'Monday.' }))], [[], []]);
  assert.deepEqual(holdsOf('t3', entry('command_execution', { input: 'ls', output: 'three shelves' })), { parts: [{ is: 'command', id: 'a' }, { is: 'result', id: 'a' }] });
  assert.deepEqual(holdsOf('t3', entry('command_execution', { input: 'ls' })), { parts: [{ is: 'command', id: 'a' }] });
  assert.deepEqual(saidIn(entry('proposed_plan', { markdown: 'First the audit.' })), [['an agent', 'First the audit.']]);
});

const SAYS: [string, string, Fields, [string, string][], string[]][] = [
  ['a search in files', 'file_search', { pattern: 'refund.*pallet', results: [{ fileName: 'returns.ts', line: 7, preview: 'three shelves' }] }, [['an agent', 'refund.*pallet']], ['command', 'result']],
  ['a search in files that found nothing', 'file_search', { pattern: 'forklift' }, [['an agent', 'forklift']], ['command']],
  ['a handover from one program to another', 'handoff', { contextHandoffId: 'c', strategy: 'full_thread_summary', summary: 'User: When does the pilot start?', toModel: 'm', toProviderInstanceId: 'codex', toProviderThreadId: 'p', fromModelSelections: [], fromProviderInstanceIds: ['claude'], fromProviderThreadIds: ['q'] }, [['a program', 'User: When does the pilot start?']], ['words']],
  ['a handover without a word', 'handoff', { contextHandoffId: 'c', strategy: 'manual_context', toProviderInstanceId: 'codex', toProviderThreadId: 'p', fromProviderInstanceIds: [], fromProviderThreadIds: [] }, [], ['words']],
  ['a question for a link to a computer', 'link_request', { hint: 'the small server', reason: 'The audit runs there.', linkStatus: 'linked', requestedAccess: 'full', url: 'https://harbor.example', linkedAccess: 'full', linkedEnvironmentId: 'e', linkedLabel: 'harbor' }, [['an agent', 'The audit runs there.\nthe small server']], ['words']],
  ['a link that did not come about', 'link_request', { reason: 'The audit runs there.', linkStatus: 'failed', failure: 'Ask for the link again.' }, [['an agent', 'The audit runs there.'], ['a program', 'Ask for the link again.']], ['words']],
  ['a report to those who make T3', 'feedback_request', { feedbackStatus: 'sent', preview: { kind: 'bug', subject: 'The list jumps', expected: 'It stays.', actual: 'It jumps.', workaround: 'none', trace: null } }, [['an agent', 'The list jumps\nIt stays.\nIt jumps.\nnone']], ['words']],
  ['a turn that somebody stopped', 'run_interrupt_request', { message: 'Stopped by an agent: too long', stoppedBy: { threadId: 'two' } }, [], []],
];
for (const [what, type, fields, says, parts] of SAYS) test(`an entry of T3 is known, and tells who wrote its words: ${what}`, () => {
  const text = entry(type, fields);
  assert.deepEqual([saidIn(text), holdsOf('t3', text), lineOf('t3', text)!.unread], [says, { parts: parts.map((is) => ({ is, id: 'a' })) }, undefined]);
});

/** A thread and a turn as T3 0.1.18 keeps them, with what no word can stand in. */
const thread = (more: Fields = {}) => row('threads', { title: 'The pilot', branchPullRequest: { number: 7, title: 'Move the shelves' }, historyOrigin: 'native', ...more }, { title: 'The pilot' });
const NEW: [string, unknown, true | undefined][] = [
  ['a sign', true, undefined], ['nothing', null, undefined], ['a number', 7, undefined], ['a word of T3', 'v1_import', undefined],
  ['a time and an address', { at: AT, from: ['https://example.com/a?b=1'] }, undefined],
  ['a sentence', 'After the audit.', true], ['a sentence deep inside', { notes: [{ said: 'After the audit.' }] }, true], ['a word in other letters', '\u5bc6\u7801', true],
];
test('a thread and a turn of T3 0.1.18 are known, with all their fields', () => {
  for (const text of [thread(), thread({ branchPullRequest: null, historyOrigin: 'v1_import' }), row('runs', { status: 'completed', freshContext: true })]) {
    assert.deepEqual([lineOf('t3', text)!.unread, holdsOf('t3', text)], [undefined, { parts: [] }]);
  }
});
for (const [what, value, unread] of NEW) {
  test(`a new field of a row in which nobody speaks makes it strange, and ${unread ? 'counts as not read' : 'hides no word'}: ${what}`, () => {
    for (const text of [thread({ dreams: value }), row('runs', { status: 'completed', dreams: value })]) {
      assert.deepEqual([lineOf('t3', text)!.unread, holdsOf('t3', text)], [unread, { parts: [], strange: true }]);
    }
  });
}
test('a known field that is missing or of another type counts as not read, whatever stands in it', () => {
  for (const text of [thread({ title: 7 }), row('runs', { ordinal: 1 }), row('dreams', { ordinal: 1 }), entry('hologram')]) assert.equal(lineOf('t3', text)!.unread, true);
});

const gives = (...files: [name: string, mimeType?: unknown][]) => message({ attachments: files.map(([name, mimeType]) => ({ type: 'file', id: 'f', name, sizeBytes: 7, ...mimeType === undefined ? {} : { mimeType } })) });
const NOTHING_TO_READ: [string, string, unknown?][] = [
  ['a film', 'dock.mp4', 'video/mp4'], ['sound', 'call.m4a', 'audio/x-m4a; codecs=aac'], ['a picture that T3 takes for a file', 'shelf.TIF', 'IMAGE/tiff'],
  ['an archive', 'shelves.zip', 'application/zip'], ['an archive from Windows', 'shelves.zip', 'application/x-zip-compressed'], ['another archive', 'shelves.tgz', 'application/gzip'],
  ['a drawing', 'quay.dwg', 'image/vnd.dwg'], ['a drawing by another name', 'quay.dxf', 'application/dxf'],
  ['a drawing of which the browser says nothing', 'quay.DWG', ''], ['the same as T3 may note it', 'quay.dwg', 'application/octet-stream'], ['a film of which the browser says nothing', 'dock.of.today.mkv', ''],
];
const MAY_BE_READ: [string, string, unknown?][] = [
  ['a printout', 'plan.pdf', 'application/pdf'], ['a table', 'drivers.csv', 'text/csv'], ['a mail', 'returns.eml', 'message/rfc822'],
  ['an office document', 'plan.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['an old office document', 'plan.doc', 'application/msword'],
  ['a text of which nobody knows the kind', 'notes.md', 'application/octet-stream'], ['a form that nobody knows', 'plan.crate', 'application/octet-stream'], ['a name without an ending', 'mp4', ''],
  ['a kind that nobody knows, whatever its name', 'plan.zip', 'application/x-crate'], ['a kind that is no text', 'dock.mp4', 7], ['no kind at all', 'dock.mp4'],
  ['a program that has the ending of a film', 'shelf.ts', 'video/mp2t'], ['the same from Windows', 'shelf.ts', 'video/vnd.dlna.mpeg-tts'], ['a list of films', 'films.m3u', 'audio/x-mpegurl'],
];
for (const [what, name, kind] of NOTHING_TO_READ) {
  test(`a file in which no words stand is a document given, and nothing of it counts as not read: ${what}`, () => {
    const text = gives([name, kind]);
    assert.deepEqual([lineOf('t3', text)!.unread, holdsOf('t3', text)], [undefined, { parts: [{ is: 'words', id: 'a' }, { is: 'document given', id: 'a' }] }]);
  });
}
for (const [what, name, kind] of MAY_BE_READ) {
  test(`a file in which words may stand counts as not read, also beside a film: ${what}`, () => {
    for (const text of [gives([name, kind]), gives([name, kind], ['dock.mp4', 'video/mp4'])]) assert.equal(lineOf('t3', text)!.unread, true);
    assert.deepEqual(holdsOf('t3', gives([name, kind])), { parts: [{ is: 'words', id: 'a' }, { is: 'document given', id: 'a' }] });
  });
}
test('what was attached to an answer in a box counts as what was attached to a message', () => {
  const ofBox = (beside: unknown) => box({ questionAnswer: { answers: { when: ['The second.'] }, attachmentsByQuestionId: beside } });
  const file = (type: string, name: string, mimeType: string) => ({ type, id: 'f', name, mimeType, sizeBytes: 7 });
  const [picture, film, printout] = [file('image', 'quay.png', 'image/png'), file('file', 'dock.mp4', 'video/mp4'), file('file', 'plan.pdf', 'application/pdf')];
  const read = (beside: unknown) => [lineOf('t3', ofBox(beside))!.unread, holdsOf('t3', ofBox(beside))!.parts.map(({ is, id }) => [is, id]).slice(1), holdsOf('t3', ofBox(beside))!.strange];
  assert.deepEqual([{}, { when: [] }, { when: [picture], who: [film] }].map(read), [[undefined, [], undefined], [undefined, [], undefined], [undefined, [['picture given', 'a'], ['document given', 'a']], undefined]]);
  assert.deepEqual([{ when: [picture, printout] }, { when: [film], who: [printout] }].map((one) => read(one)[0]), [true, true]);
  assert.deepEqual([{ when: [file('hologram', 'dock.mp4', 'video/mp4')] }, { when: 'a film' }].map((one) => [read(one)[0], read(one)[2]]), [[true, true], [true, true]]);
  assert.deepEqual(saidIn(ofBox({ when: [film] })).at(-1), ['the person, answering', 'The second.']);
});
test('what was attached in a form that nobody knows counts as not read, whatever its kind says', () => {
  const text = message({ attachments: [{ type: 'hologram', name: 'dock.mp4', mimeType: 'video/mp4' }] });
  assert.deepEqual([lineOf('t3', text)!.unread, holdsOf('t3', text)!.strange], [true, true]);
});

const STRANGE: [string, string][] = [
  ['an entry of an unknown type', entry('hologram', { shape: 'a pallet' })],
  ['a field that nobody knows', message({ mood: 'good' })],
  ['a field of another type', message({ text: 7 })],
  ['a table that nobody knows', row('dreams', {})],
  ['no JSON inside', rowText({ id: 'messages/a', row: { payload_json: 'After the audit.' } })],
  ['no JSON at all', 'After the audit.'],
  ['a role that nobody knows', message({ role: 'narrator' })],
];
for (const [what, text] of STRANGE) {
  test(`strange, and nothing in it is the person's by mistake: ${what}`, () => {
    assert.equal(holdsOf('t3', text)!.strange, true);
    if (what !== 'a field that nobody knows') assert.ok(!whoIn(text).some((who) => who!.startsWith('the person')));
  });
}

test('a row tells its id, the time that T3 gave it and when it was said', () => {
  const later = '2026-12-15T09:00:00.000Z';
  assert.deepEqual(tellsOf('t3', message({}, { updated_at: later })), { id: 'messages/a', version: later, said: AT });
  assert.deepEqual(tellsOf('t3', row('runs', {}, { created_at: undefined, updated_at: undefined, requested_at: AT, completed_at: later })), { id: 'runs/a', version: later, said: AT });
  assert.deepEqual(tellsOf('t3', entry('reasoning', { startedAt: AT, text: 'x' }, { created_at: undefined, updated_at: later })), { id: 'turn_items/a', version: later, said: AT });
});

/** The other tables, of which an older archive has rows too. */
const BESIDE: [string, Fields][] = [
  ['nodes', { kind: 'turn', countsForRun: true, rootNodeId: 'n', threadId: 'one', status: 'completed', runtimeRequestId: null }],
  ['checkpoints', { ref: 'refs/a', scopeId: 's', threadId: 'one', status: 'ready', capturedAt: AT, ordinalWithinScope: 1, files: [{ path: 'shelf plan.md', kind: 'added' }] }],
  ['checkpoint_scopes', { cwd: '/work/returns', kind: 'run', threadId: 'one' }],
  ['run_attempts', { attemptOrdinal: 1, runId: 'run-1', status: 'completed', reason: 'initial', providerTurnId: null }],
  ['provider_turns', { ordinal: 1, providerThreadId: 'p', status: 'completed', tokenUsage: { usedTokens: 7 } }],
  ['provider_sessions', { cwd: '/work/returns', status: 'ready', driver: 'claudeAgent', extensionStatuses: [], lastError: null, capabilities: {} }],
  ['context_transfers', { sourceThreadId: 'one', status: 'done', type: 'fork', error: null, sourcePoint: { runId: 'run-1' } }],
  ['context_handoffs', { threadId: 'one', status: 'done', strategy: 'full', toProviderThreadId: 'p', history: { messages: [{ text: 'When does the pilot start?' }] }, summaryText: null }],
];
for (const [table, kept] of BESIDE) {
  test(`a row in which nobody speaks is known: ${table}`, () => {
    const text = row(table, kept);
    assert.deepEqual([lineOf('t3', text)!.unread, holdsOf('t3', text), saidIn(text)], [undefined, { parts: [] }, []]);
  });
}

test('the summary of a handover is a program\'s', () => {
  const text = row('context_handoffs', { threadId: 'one', status: 'done', strategy: 'full', toProviderThreadId: 'p', summaryText: 'The pilot was planned.' });
  assert.deepEqual(saidIn(text), [['a program', 'The pilot was planned.']]);
});

const project = (more: Fields = {}) => rowText({ id: 'projects/a', row: { project_id: 'a', title: 'The quay', workspace_root: '/work/returns', scripts_json: '[]', created_at: AT, updated_at: AT, deleted_at: null, has_custom_title: 1, ...more } });
test('the name of a project is searched, and nobody knows whose it is', () => {
  assert.deepEqual([saidIn(project()), holdsOf('t3', project()), lineOf('t3', project())!.unread], [[['nobody knows who', 'The quay']], { parts: [{ is: 'words', id: 'a' }] }, undefined]);
});
test('a script of a project, and what an extension says, are not read yet', () => {
  const extension = row('provider_sessions', { cwd: '/work', extensionStatuses: [{ said: 'After the audit.' }] });
  for (const text of [project({ scripts_json: '[{"name":"count the shelves"}]' }), extension]) assert.equal(lineOf('t3', text)!.unread, true, text);
});

test('words of a project or a handover beside an unknown field are searched, and the row counts as not read all the same', () => {
  const handoff = row('context_handoffs', { threadId: 'one', status: 'done', strategy: 'full', toProviderThreadId: 'p', summaryText: 'The pilot was planned.', note: 'After the audit.' });
  for (const [text, words] of [[project({ note: 'After the audit.' }), 'The quay'], [handoff, 'The pilot was planned.']] as const) {
    assert.deepEqual([saidIn(text).map((one) => one[1]), lineOf('t3', text)!.unread], [[words], true], text);
  }
});

test('rows that only count are read, unless words could stand in one', () => {
  const counted = (more: Fields) => lineOf('t3', rowText({ id: 'thread_item_counts/a', row: { thread_id: 'one', item_count: 2, ...more } }))!;
  assert.deepEqual([counted({}).unread, counted({}).holds, counted({ note: 'After the audit.' }).unread], [undefined, { parts: [] }, true]);
});

test('what a schedule sends is a program\'s, and the steps of a plan or a list are an agent\'s', () => {
  const schedule = rowText({ id: 'scheduled_tasks/a', row: { task_id: 'a', title: 'Nightly count', prompt: 'Count the shelves.' } });
  const steps = [{ id: '1', text: 'Count the shelves.', status: 'pending' }];
  for (const [text, who, words] of [[schedule, 'a program', 'Nightly count\nCount the shelves.'], [row('plans', { kind: 'todo_list', steps }), 'an agent', 'Count the shelves.'], [entry('todo_list', { steps }), 'an agent', 'Count the shelves.']] as const) {
    assert.deepEqual([saidIn(text), lineOf('t3', text)!.unread], [[[who, words]], undefined], text);
  }
  assert.equal(lineOf('t3', row('context_transfers', { basePoint: { runId: 'run-1' }, resolution: { why: 'After the audit.' } }))!.unread, true);
});
