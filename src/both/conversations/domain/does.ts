import { fieldsOf, fromJson } from '../../json.ts';

type Fields = Record<string, unknown>;
/** One thing that an agent did. `id` is that of the call, `about` names on what it did it, `text` is what it typed or changed, and `gave` what came back. `named`: T3 names a file that has all of that. */
export type Did = { id?: string; did: string; about?: string; text?: string; gave?: string; named?: true };

const isText = (said: unknown): said is string => typeof said === 'string' && said !== '';
const listOf = (said: unknown): unknown[] => Array.isArray(said) ? said : [];
const lines = (n: number, how: string) => `${n} ${n === 1 ? 'line' : 'lines'} ${how}`;
const changed = (more: number, less: number) => [more && lines(more, 'added'), less && lines(less, 'taken out')].filter(isText).join(', ');
/** A longer command, or one of many lines, stands below and not beside the time. */
const BESIDE = 120;

/** The text in what a tool gave back, whatever form that has. */
function textOf(gave: unknown): string {
  if (typeof gave === 'string') return gave;
  if (Array.isArray(gave)) return gave.map(textOf).filter(Boolean).join('\n');
  const { file, content, text } = fieldsOf(gave);
  const inner = [fieldsOf(file).content, text, content].find((one) => typeof one === 'string' || Array.isArray(one));
  if (inner !== undefined) return textOf(inner);
  return gave === undefined || gave === null || fieldsOf(gave).type === 'image' ? '' : JSON.stringify(gave);
}

function ran(command: unknown): Did {
  const typed = isText(command) ? command.trim() : '';
  const [first = ''] = typed.split('\n');
  return typed.length <= BESIDE && first === typed ? { did: 'ran a command', ...typed ? { about: typed } : {} } : { did: 'ran a command', text: typed };
}
/** So many lines stand in only one of the two texts. */
function differ(before: unknown, now: unknown) {
  const [old, next] = [before, now].map((one) => isText(one) ? one.split('\n') : []) as [string[], string[]];
  const only = (all: string[], others: string[]) => {
    const left = Map.groupBy(others, (one) => one);
    return all.filter((one) => !left.get(one)?.splice(0, 1).length).length;
  };
  return changed(only(next, old), only(old, next));
}
/** `name` as the agent's program calls the tool. */
function used(name: unknown, given: unknown): Did {
  const input = fieldsOf(given);
  const path = [input.file_path, input.notebook_path, input.path].find(isText);
  if (name === 'Bash') return ran(input.command);
  if (name === 'Read' && path) return { did: 'read a file', about: path };
  if (['Edit', 'MultiEdit', 'Write', 'NotebookEdit'].includes(String(name)) && path) {
    const edits = Array.isArray(input.edits) ? input.edits.map(fieldsOf) : [input];
    return { did: 'changed a file', about: path, text: edits.map((one) => differ(one.old_string, one.new_string ?? one.content ?? one.new_source)).filter(Boolean).join(', ') };
  }
  const typed = Object.keys(input).length ? JSON.stringify(input) : '';
  return { did: 'used a tool', ...isText(name) ? { about: name } : {}, ...typed ? { text: typed } : {} };
}

function entryDid(entry: Fields): Did[] {
  const { id, type, input, output, toolName, fileName, diffStr = '', savedOutputPath, patterns, results, prompt, result } = entry;
  const called = isText(id) ? { id } : {};
  switch (type) {
    case 'command_execution': return [{ ...called, ...ran(input), gave: textOf(output), ...isText(savedOutputPath) ? { named: true } : {} }];
    case 'dynamic_tool': return [{ ...called, ...used(toolName, input), gave: textOf(output) }];
    case 'file_change': {
      const all = String(diffStr).split('\n');
      const of = (sign: string) => all.filter((one) => one.startsWith(sign) && !one.startsWith(sign.repeat(3))).length;
      return [{ ...called, did: 'changed a file', ...isText(fileName) ? { about: fileName } : {}, text: changed(of('+'), of('-')) }];
    }
    case 'web_search': return [{ ...called, did: 'searched the web', about: listOf(patterns).filter(isText).join(', '), gave: textOf(results) }];
    case 'subagent': return [{ ...called, did: 'sent out another agent', ...isText(prompt) ? { text: prompt } : {}, gave: textOf(result) }];
    default: return [];
  }
}

/** A patch of Codex, by the files that it names. What came back belongs to all of them, and stands with the last one. */
function patched(patch: string, called: { id?: string }): Did[] {
  const files = patch.split(/^\*\*\* (?:Add|Delete|Update) File: /m).slice(1).map((one) => one.split('\n'));
  return files.map(([path = '', ...all], at) => {
    const of = (sign: string) => all.filter((one) => one.startsWith(sign)).length;
    return { ...at === files.length - 1 ? called : {}, did: 'changed a file', about: path.trim(), text: changed(of('+'), of('-')) };
  });
}
/** What the others call the tools that Claude Code has too. */
const COMMANDS: ReadonlySet<unknown> = new Set(['bash', 'exec_command', 'powershell', 'shell', 'shell_command']);
/** `given` is an object, or the text of one, or for a tool without fields only a text. */
function calledSo(name: unknown, given: unknown, called: { id?: string }): Did[] {
  const read = typeof given === 'string' ? fromJson(given) : given;
  const { command, cmd, path, old_str: before, new_str: now, file_text: whole, input, patch } = fieldsOf(read);
  const typed = [given, input, patch].find((one) => typeof one === 'string' && one.includes('*** Begin Patch'));
  if (name === 'apply_patch' && typeof typed === 'string') return patched(typed, called);
  // A list begins with the shell and its switch.
  if (COMMANDS.has(name)) return [{ ...called, ...ran(Array.isArray(command) ? command.at(-1) : command ?? cmd) }];
  if (name === 'view') return [{ ...called, ...used('Read', { path }) }];
  if (name === 'edit' || name === 'create') return [{ ...called, ...used('Edit', { path, old_string: before, new_string: now ?? whole }) }];
  if (typeof given === 'string' && !Object.keys(fieldsOf(read)).length) return [{ ...called, did: 'used a tool', ...isText(name) ? { about: name } : {}, text: given }];
  return [{ ...called, ...used(name, read) }];
}
/** The item in a line of Codex. The first files had it without anything around it. */
const itemOf = (line: string) => {
  const whole = fieldsOf(fromJson(line));
  return whole.type === 'response_item' ? fieldsOf(whole.payload) : whole;
};
function codexDid(line: string): Did[] {
  const { type, id, call_id: call = id, name, action, arguments: given, input } = itemOf(line);
  const called = isText(call) ? { id: call } : {};
  switch (type) {
    case 'function_call': return calledSo(name, given, called);
    case 'custom_tool_call': return calledSo(name, input, called);
    case 'local_shell_call': return calledSo('shell', action, called);
    case 'web_search_call': return [{ ...called, did: 'searched the web', about: [fieldsOf(action).query].filter(isText).join('') }];
    case 'image_generation_call':
    case 'tool_search_call': return [{ ...called, did: 'used a tool', about: type }];
    default: return [];
  }
}
function copilotDid(line: string): Did[] {
  const { type, data } = fieldsOf(fromJson(line));
  const { toolCallId: call, toolName, arguments: given } = fieldsOf(data);
  return type === 'tool.execution_start' ? calledSo(toolName, given, isText(call) ? { id: call } : {}) : [];
}

const blocksOf = (line: string) => listOf(fieldsOf(fieldsOf(fromJson(line)).message).content).map(fieldsOf);

/** What an agent did in a line of a conversation. A line of T3 has what came back beside it. */
export function didIn(source: string, line: string): Did[] {
  if (source === 't3') return entryDid(fieldsOf(fromJson(String(fieldsOf(fieldsOf(fromJson(line)).row).payload_json))));
  if (source === 'codex') return codexDid(line);
  if (source === 'copilot') return copilotDid(line);
  return blocksOf(line).filter(({ type }) => type === 'tool_use').map(({ id, name, input }) => ({ ...isText(id) ? { id } : {}, ...used(name, input) }));
}
/** What came back to this call, in a line of its own. */
export function gaveIn(source: string, line: string, call: string) {
  if (source === 'codex') {
    const { output } = itemOf(line);
    // The first ones gave a text of an object, with the output in it.
    const inner = typeof output === 'string' && output.startsWith('{') ? fieldsOf(fromJson(output)).output : undefined;
    return textOf(typeof inner === 'string' ? inner : output);
  }
  if (source === 'copilot') {
    const { result, error } = fieldsOf(fieldsOf(fromJson(line)).data);
    return textOf(result ?? fieldsOf(error).message);
  }
  return textOf(blocksOf(line).filter(({ type, tool_use_id: id }) => type === 'tool_result' && id === call).map(({ content }) => content));
}

/** Where a text lacks something, between `before` and `after`. `first` and `last`: so many letters of it were kept. `middle`: so many are gone. `named`: there was a file with all of it. */
export type Cut = { before: string; after: string; how: 'first' | 'last' | 'middle'; letters: number; named?: true };
const ENDS = /\s*… output truncated for transport\s*$/;
const MIDDLE = /\[(\d+) characters truncated\]/g;
/** What T3 keeps of the output of Claude Code, and the end that it keeps of that of Copilot. Nothing in the row says that more was there. */
const [KEPT_FIRST, KEPT_LAST] = [30_000, 8_000];

/** Whether T3 cut this, as far as the text shows it. `program` is the agent's. */
export function cutIn(text: string, program: string | undefined, isNamed = false): Cut | undefined {
  const named = isNamed ? { named: true as const } : {};
  const end = ENDS.exec(text);
  // What was cut on its way to the browser has lost its file.
  if (end) return { before: text.slice(0, end.index), after: '', how: 'first', letters: end.index, named: true };
  const [middle, ...more] = text.matchAll(MIDDLE);
  if (middle && !more.length) return { before: text.slice(0, middle.index), after: text.slice(middle.index + middle[0].length), how: 'middle', letters: Number(middle[1]), ...named };
  if (text.length === KEPT_FIRST) return { before: text, after: '', how: 'first', letters: KEPT_FIRST, ...named };
  if (text.length === KEPT_LAST && !['Claude Code', 'Codex'].includes(program ?? '')) return { before: '', after: text, how: 'last', letters: KEPT_LAST, ...named };
  return undefined;
}
