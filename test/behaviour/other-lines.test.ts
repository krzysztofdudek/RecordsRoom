import assert from 'node:assert/strict';
import test from 'node:test';
import { didIn, gaveIn, holdsOf, lineOf } from '../../src/both/conversations/offers.ts';

type Fields = Record<string, unknown>;
const AT = '2026-12-15T08:30:00.000Z';
const ASKED = 'When does the pilot start?';
const TOLD = 'The pilot starts on Monday.';
const event = (type: string, data: Fields = {}, more: Fields = {}) => ({ type, id: 'event-1', parentId: null, timestamp: AT, data, ...more });
const item = (type: string, its: Fields = {}) => ({ timestamp: AT, type: 'response_item', payload: { type, ...its } });
const message = (role: string, ...content: Fields[]) => item('message', { id: 'item-1', role, content });
const typed = (text: unknown) => ({ type: 'input_text', text });
const happened = (type: string, its: Fields = {}) => ({ timestamp: AT, type: 'event_msg', payload: { type, ...its } });
const PATCH = '*** Begin Patch\n*** Update File: shelves.md\n@@\n-Two shelves.\n+Three shelves.\n+One is new.\n*** Add File: Plan.md\n+Count them.\n*** End Patch';

type Case = [source: string, what: string, line: unknown, parts: [string, string?][], said?: [string, string][], unread?: true];
const KNOWN: Case[] = [
  ['copilot', 'words that somebody typed', event('user.message', { content: ASKED, transformedContent: `<now>today</now>${ASKED}`, messageId: 'said-1' }), [['words', 'said-1']], [['nobody knows who', ASKED]]],
  ['copilot', 'words without an id of their own', event('user.message', { content: ASKED }), [['words', 'event-1']], [['nobody knows who', ASKED]]],
  ['copilot', 'words that a skill put there', event('user.message', { content: ASKED, source: 'skill-counting' }), [['words', 'event-1']], [['a program', ASKED]]],
  ['copilot', 'words that one agent said to another', event('user.message', { content: ASKED }, { agentId: 'agent-2' }), [['words', 'event-1']], [['an agent', ASKED]]],
  ['copilot', 'a prompt that a program sent', event('user.message', { content: `[from a program: nightly check]\n${ASKED}` }), [['words', 'event-1']], [['a program', `[from a program: nightly check]\n${ASKED}`]]],
  ['copilot', 'words with a file beside them', event('user.message', { content: ASKED, attachments: [{ type: 'file', path: 'shelves.md' }] }), [['words', 'event-1'], ['document given', 'event-1']], [['nobody knows who', ASKED]], true],
  ['copilot', 'an answer, with what the agent thought', event('assistant.message', { messageId: 'said-2', content: TOLD, reasoningText: 'First the audit.', toolRequests: [{ toolCallId: 'call-1' }] }), [['thinking', 'said-2'], ['words', 'said-2']], [['an agent', TOLD]]],
  ['copilot', 'an answer that only asks for a command', event('assistant.message', { messageId: 'said-2', content: '', toolRequests: [{ toolCallId: 'call-1' }] }), []],
  ['copilot', 'a command', event('tool.execution_start', { toolCallId: 'call-1', toolName: 'bash', arguments: { command: 'ls' } }), [['command', 'call-1']]],
  ['copilot', 'a result', event('tool.execution_complete', { toolCallId: 'call-1', success: true, result: { content: 'three' } }), [['result', 'call-1']]],
  ['copilot', 'the short form of what was said before', event('session.compaction_complete', { summaryContent: TOLD }), [['words', 'event-1']], [['an agent', TOLD]]],
  ['copilot', 'a short form that did not come about', event('session.compaction_complete', { success: false }), []],
  ['copilot', 'usage', event('session.usage_record', { usage: {} }), [['usage']]],
  ['copilot', 'what the program told its agent', event('system.message', { role: 'system', content: 'You count shelves.' }), []],
  ['copilot', 'a hook', event('hook.start', { hookType: 'stop' }), []],
  ['codex', 'words that somebody typed', message('user', typed(ASKED)), [['words', 'item-1']], [['nobody knows who', ASKED]]],
  ['codex', 'words behind what the program put before them', message('user', typed('# AGENTS.md instructions for /work/returns\nCount.'), typed('<environment_context>\n</environment_context>'), typed(ASKED)), [['words', 'item-1']],
    [['a program', '# AGENTS.md instructions for /work/returns\nCount.'], ['a program', '<environment_context>\n</environment_context>'], ['nobody knows who', ASKED]]],
  ['codex', 'a prompt that a program sent in two blocks', message('user', typed('[from a program: nightly check]'), typed(ASKED)), [['words', 'item-1']], [['a program', '[from a program: nightly check]'], ['a program', ASKED]]],
  ['codex', 'an answer', message('assistant', { type: 'output_text', text: TOLD }), [['words', 'item-1']], [['an agent', TOLD]]],
  ['codex', 'an item of the first files', { type: 'message', role: 'user', content: [typed(ASKED)] }, [['words']], [['nobody knows who', ASKED]]],
  ['codex', 'the first line of the first files', { id: 'returns', timestamp: AT, instructions: 'Count.' }, []],
  ['codex', 'a state of the first files', { record_type: 'state' }, []],
  ['codex', 'what the program told its agent', message('developer', typed('You count shelves.')), []],
  ['codex', 'a picture that was given', message('user', typed(ASKED), { type: 'input_image', image_url: 'data:image/png;base64,iVBORw0KGgo=' }), [['words', 'item-1'], ['picture given', 'item-1']], [['nobody knows who', ASKED]]],
  ['codex', 'a file that was given', message('user', { type: 'input_file', filename: 'shelves.md' }), [['document given', 'item-1']], [], true],
  ['codex', 'thinking', item('reasoning', { id: 'item-1', summary: [] }), [['thinking', 'item-1']]],
  ['codex', 'a command', item('function_call', { id: 'item-1', call_id: 'call-1', name: 'shell', arguments: '{}' }), [['command', 'call-1']]],
  ['codex', 'a search', item('web_search_call', { id: 'item-1', action: { query: 'shelves' } }), [['command', 'item-1']]],
  ['codex', 'a result', item('function_call_output', { call_id: 'call-1', output: 'three' }), [['result', 'call-1']]],
  ['codex', 'a picture that a tool took', item('custom_tool_call_output', { call_id: 'call-1', output: [{ type: 'input_image', image_url: 'data:' }] }), [['result', 'call-1'], ['picture taken', 'call-1']]],
  ['codex', 'an event that says a message again', happened('user_message', { message: ASKED }), []],
  ['codex', 'usage', happened('token_count', { info: {} }), [['usage']]],
  ['codex', 'the short form of what was said before', { timestamp: AT, type: 'compacted', payload: { message: TOLD } }, [['words']], [['an agent', TOLD]]],
  ['codex', 'a short form that only the program can read', { timestamp: AT, type: 'compacted', payload: { message: '', replacement_history: [] } }, []],
  ['codex', 'where the conversation stands', { timestamp: AT, type: 'turn_context', payload: { cwd: '/work/returns' } }, []],
];
for (const [source, what, line, parts, said = [], unread] of KNOWN) {
  test(`a line of ${source} is known: ${what}`, () => {
    const { holds, said: words, unread: left } = lineOf(source, JSON.stringify(line))!;
    assert.deepEqual([holds, words, left], [{ parts: parts.map(([is, id]) => id === undefined ? { is } : { is, id }) }, said.map(([who, text]) => ({ who, text })), unread]);
  });
}

const STRANGE: [string, string, unknown, ...string[]][] = [
  ['copilot', 'half a line', '{"type":"user.mess'],
  ['copilot', 'a type nobody knows', event('voice.message', { content: ASKED })],
  ['copilot', 'words under another name', event('user.message', { words: ASKED })],
  ['copilot', 'words that are no text', event('user.message', { content: [ASKED] }), 'words'],
  ['codex', 'half a line', '{"timestamp":"2026'],
  ['codex', 'a type nobody knows', { timestamp: AT, type: 'voice', payload: {} }],
  ['codex', 'an item nobody knows', item('voice', { text: ASKED })],
  ['codex', 'an event nobody knows', happened('voice', { text: ASKED })],
  ['codex', 'a block nobody knows, beside words', message('user', { type: 'voice' }, typed(ASKED)), 'words'],
  ['codex', 'a message of somebody else', message('person', typed(ASKED)), 'words'],
  ['codex', 'a message without content', item('message', { role: 'user' })],
  ['codex', 'a line that names no type', { words: ASKED }],
];
for (const [source, what, line, ...parts] of STRANGE) {
  test(`a line of ${source} is strange and counts as unread: ${what}`, () => {
    const { holds, unread } = lineOf(source, typeof line === 'string' ? line : JSON.stringify(line))!;
    assert.deepEqual([holds.parts.map(({ is }) => is), holds.strange, unread], [parts, true, true]);
  });
}

test('a line of more than 4 million characters is strange and is not looked through', () => {
  const long = 'x'.repeat(4 * 1024 * 1024);
  for (const [source, line] of [['codex', message('user', typed(long))], ['copilot', event('user.message', { content: long })]] as const) {
    assert.deepEqual([lineOf(source, JSON.stringify(line)), holdsOf(source, JSON.stringify(line))], [undefined, { parts: [], strange: true }]);
  }
});

const DID: [string, string, unknown, Fields[]][] = [
  ['copilot', 'a command', event('tool.execution_start', { toolCallId: 'c', toolName: 'bash', arguments: { command: 'ls shelves', description: 'List' } }), [{ id: 'c', did: 'ran a command', about: 'ls shelves' }]],
  ['copilot', 'a file that it read', event('tool.execution_start', { toolCallId: 'c', toolName: 'view', arguments: { path: 'shelves.md' } }), [{ id: 'c', did: 'read a file', about: 'shelves.md' }]],
  ['copilot', 'a file that it changed', event('tool.execution_start', { toolCallId: 'c', toolName: 'edit', arguments: { path: 'shelves.md', old_str: 'Two', new_str: 'Three\nOne is new' } }), [{ id: 'c', did: 'changed a file', about: 'shelves.md', text: '2 lines added, 1 line taken out' }]],
  ['copilot', 'a file that it made', event('tool.execution_start', { toolCallId: 'c', toolName: 'create', arguments: { path: 'Plan.md', file_text: 'Count them.' } }), [{ id: 'c', did: 'changed a file', about: 'Plan.md', text: '1 line added' }]],
  ['copilot', 'another tool', event('tool.execution_start', { toolCallId: 'c', toolName: 'skill', arguments: { skill: 'counting' } }), [{ id: 'c', did: 'used a tool', about: 'skill', text: '{"skill":"counting"}' }]],
  ['codex', 'a command in a list', item('function_call', { call_id: 'c', name: 'shell', arguments: '{"command":["bash","-lc","ls shelves"]}' }), [{ id: 'c', did: 'ran a command', about: 'ls shelves' }]],
  ['codex', 'a command in a text', item('function_call', { call_id: 'c', name: 'exec_command', arguments: '{"cmd":"ls shelves"}' }), [{ id: 'c', did: 'ran a command', about: 'ls shelves' }]],
  ['codex', 'a command of the first files', { type: 'local_shell_call', call_id: 'c', action: { type: 'exec', command: ['ls'] } }, [{ id: 'c', did: 'ran a command', about: 'ls' }]],
  ['codex', 'a patch of two files', item('custom_tool_call', { call_id: 'c', name: 'apply_patch', input: PATCH }), [{ did: 'changed a file', about: 'shelves.md', text: '2 lines added, 1 line taken out' }, { id: 'c', did: 'changed a file', about: 'Plan.md', text: '1 line added' }]],
  ['codex', 'a tool that takes only a text', item('custom_tool_call', { call_id: 'c', name: 'exec', input: 'count(shelves)' }), [{ id: 'c', did: 'used a tool', about: 'exec', text: 'count(shelves)' }]],
  ['codex', 'a search', item('web_search_call', { id: 'c', action: { type: 'search', query: 'shelves' } }), [{ id: 'c', did: 'searched the web', about: 'shelves' }]],
];
for (const [source, what, line, all] of DID) test(`what an agent did in a line of ${source} is told: ${what}`, () => assert.deepEqual(didIn(source, JSON.stringify(line)), all));

const GAVE: [string, string, unknown, string][] = [
  ['copilot', 'a text', event('tool.execution_complete', { toolCallId: 'c', result: { content: 'three', structuredContent: {} } }), 'three'],
  ['copilot', 'why it failed', event('tool.execution_complete', { toolCallId: 'c', success: false, error: { code: 'x', message: 'No such shelf.' } }), 'No such shelf.'],
  ['codex', 'a text', item('function_call_output', { call_id: 'c', output: 'three' }), 'three'],
  ['codex', 'a text inside another', item('function_call_output', { call_id: 'c', output: '{"output":"three","metadata":{"exit_code":0}}' }), 'three'],
  ['codex', 'a text that only looks so', item('function_call_output', { call_id: 'c', output: '{"shelves":3}' }), '{"shelves":3}'],
  ['codex', 'blocks', item('custom_tool_call_output', { call_id: 'c', output: [typed('three'), typed('shelves')] }), 'three\nshelves'],
];
for (const [source, what, line, text] of GAVE) test(`what came back in a line of ${source} is told: ${what}`, () => assert.equal(gaveIn(source, JSON.stringify(line), 'c'), text));

const inCopilot = (type: string, data: Fields) => {
  const { holds, said, unread } = lineOf('copilot', JSON.stringify(event(type, data)))!;
  return [holds.parts.map(({ is }) => is), said.map(({ who, text }) => [who, text]), unread];
};

test('the other lines of Copilot are read, and an answer is the person\'s only where the line says that a person gave it', () => {
  assert.deepEqual(inCopilot('session.permissions_changed', { mode: 'plan' }), [[], [], undefined]);
  assert.deepEqual(inCopilot('external_tool.requested', { toolCallId: 'c' }), [['command'], [], undefined]);
  assert.deepEqual(inCopilot('system.notification', { content: TOLD }), [['words'], [['a program', TOLD]], undefined]);
  assert.deepEqual(inCopilot('model.message', { content: TOLD, reasoningText: 'First the audit.' }), [['thinking', 'words'], [['an agent', TOLD]], undefined]);
  const answered = (actor: string, more: Fields = {}) => inCopilot('human_response.recorded', { actor, response: { question: ASKED, answer: 'On Monday.' }, ...more })[1];
  for (const [actor, more, who] of [['human_response', {}, 'the person, answering'], ['human_response', { predicted: true }, 'nobody knows who'], ['host_automation', {}, 'nobody knows who']] as const) {
    assert.deepEqual(answered(actor, more), [['an agent', ASKED], [who, 'On Monday.']]);
  }
  assert.equal(inCopilot('human_response.recorded', { actor: 'human_response', response: { note: TOLD } })[2], true);
});
