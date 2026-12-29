import { fieldsOf, fromJson } from '../../json.ts';
import { ARTIFACT, ATTACHMENTS, BLOCKS, FILE, IN_A_RESULT, LINES, MESSAGES, NAMED_FILE, SOURCE, TASK, USAGE, fits, hides, mayHoldWords, type Form } from './claude-forms.ts';
import type { Kind, Line, Part } from './holds.ts';
import { isByAProgram, type Said, type Who } from './who.ts';

type Fields = Record<string, unknown>;
/** A longer line is not looked through. Reading one that is all brackets takes many times its size in memory, and the longest that was seen had 7 million characters. */
export const LOOKED_THROUGH = 4 * 1024 * 1024;
const DATA = '"data":"';
/** What these hold stands in a message too. So does the last prompt, and an agent is called as its conversation is. */
const REPEATS: ReadonlySet<unknown> = new Set(['queue-operation', 'api-request-blob']);

const isText = (said: unknown) => typeof said === 'string';

/** What the program showed its agent of an attached text file. Nothing when the line does not have all of the file, or shows it in another form. */
function shownOfFile(rendered: unknown, content: unknown): string[] | undefined {
  const { type, file } = fieldsOf(content);
  const { numLines, totalLines } = fieldsOf(file);
  if (type !== 'text' || !Array.isArray(rendered) || typeof numLines === 'number' && typeof totalLines === 'number' && numLines < totalLines) return undefined;
  const all = rendered.map(fieldsOf).flatMap(({ content: shown }) => Array.isArray(shown) ? shown.map(fieldsOf).map((block) => block.type === 'text' ? block.text : undefined) : [shown]);
  return all.length && all.every((one) => typeof one === 'string' && one !== '') ? all as string[] : undefined;
}

/** What of a line that is too long is no picture and no document. Those stand in one row of letters each. */
function withoutPictures(text: string) {
  const kept: string[] = [];
  let from = 0;
  for (let at = text.indexOf(DATA); at >= 0; at = text.indexOf(DATA, from)) {
    kept.push(text.slice(from, at + DATA.length));
    from = text.indexOf('"', at + DATA.length);
    if (from < 0) return text;
  }
  return [...kept, text.slice(from)].join('');
}

/** Every text in it, however deep it stands. */
const textsIn = (said: unknown): unknown[] => {
  if (said === null || typeof said !== 'object') return [said];
  if (Array.isArray(said)) return said.flatMap(textsIn);
  // A name of a field that is more than a name says something itself.
  return Object.entries(said).flatMap(([name, value]) => [...mayHoldWords(name) ? [name] : [], ...textsIn(value)]);
};

/** What a line of a conversation of Claude Code holds and says, or nothing when it is too long to look through. `noted`: for whom an older archive took whoever wrote it. */
export function claudeLine(whole: string, noted: Who = 'nobody knows who'): Line | undefined {
  const text = whole.length > LOOKED_THROUGH ? withoutPictures(whole) : whole;
  if (text.length > LOOKED_THROUGH) return undefined;
  const line = fieldsOf(fromJson(text));
  const found = new Map<string, Part>();
  const said: Said[] = [];
  let title: Line['title'];
  /** The lines alone do not tell the person from a program yet, unless it says so itself at the beginning. */
  let who: Who = fieldsOf(line.message).role === 'assistant' ? 'an agent' : noted;
  let strange = false;
  let unread = false;
  /** Whether what is strange may hold what was said. */
  let hidden = false;
  const must = (known: boolean) => {
    strange ||= !known;
    hidden ||= !known;
  };
  const expect = (said: unknown, form: Form | undefined) => {
    strange ||= !fits(said, form);
    hidden ||= hides(said, form);
  };
  const hold = (is: Kind, id?: unknown) => {
    const part = typeof id === 'string' ? { is, id } : { is };
    found.set(JSON.stringify(part), part);
  };
  const say = (text: unknown) => {
    hold('words', line.uuid);
    if (typeof text !== 'string') unread = true;
    else if (!REPEATS.has(line.type)) {
      if (!said.length && who !== 'an agent' && isByAProgram(text)) who = 'a program';
      said.push({ who, text });
    }
  };
  /** Words that nobody but the program or an agent can have written. */
  const tell = (who: Who, ...texts: unknown[]) => {
    const text = texts.filter((one) => typeof one === 'string' && one).join('\n');
    if (!text) return;
    hold('words', line.uuid);
    said.push({ who, text });
  };
  const call = (said: unknown, given: boolean) => {
    hold('words');
    if (typeof said === 'string') title = { text: said, given };
  };
  /** The text, or each block. */
  const each = (said: unknown, whole: () => void, one: (block: Fields) => void) => {
    if (isText(said)) whole();
    else if (Array.isArray(said)) for (const block of said) one(fieldsOf(block));
    else must(false);
  };
  const known = (said: Fields, forms: ReadonlyMap<unknown, Form>) => {
    expect(said, forms.get(said.type));
    if (said.type === 'image' || said.type === 'document') expect(said.source, SOURCE);
  };

  const block = (said: Fields) => {
    known(said, BLOCKS);
    switch (said.type) {
      case 'text': return say(said.text);
      case 'thinking':
      case 'redacted_thinking': return hold('thinking', line.uuid);
      case 'tool_use': return hold('command', said.id);
      case 'tool_result':
        hold('result', said.tool_use_id);
        return each(said.content, () => {}, (inner) => {
          known(inner, IN_A_RESULT);
          if (inner.type === 'image') hold('picture taken', said.tool_use_id);
        });
      case 'image': return hold('picture given', line.uuid);
      case 'document':
        unread = true;
        return hold('document given', line.uuid);
      default: unread ||= !BLOCKS.has(said.type);
    }
  };
  const saying = (content: unknown) => each(content, () => say(content), block);

  // Only texts: an object may not let itself be made into one.
  const kind = [line.type, line.subtype, line.operation].filter(isText).join('/');
  expect(line, LINES.get(kind) ?? (kind.startsWith('artifact-') ? ARTIFACT : undefined));
  switch (line.type) {
    case 'attachment': {
      const attached = fieldsOf(line.attachment);
      expect(attached, ATTACHMENTS.get(attached.type));
      if (attached.type === 'queued_command') saying(attached.prompt);
      if (attached.type === 'structured_output') tell('an agent', ...textsIn(attached.data));
      if (attached.type === 'task_status') tell('an agent', attached.deltaSummary);
      if (attached.type === 'task_reminder') {
        each(attached.content, () => must(false), (task) => {
          expect(task, TASK);
          hidden ||= mayHoldWords([task.blocks, task.blockedBy]);
          strange ||= [task.blocks, task.blockedBy].some((one) => Array.isArray(one) && one.length > 0);
          tell('an agent', task.subject, task.description, task.activeForm);
        });
      }
      if (attached.type === 'file') {
        expect(attached.content, NAMED_FILE);
        expect(fieldsOf(attached.content).file, FILE);
        const shown = shownOfFile(line.rendered, attached.content);
        if (shown) tell("the file's words", ...shown);
        else unread = true;
        hold('document given', line.uuid);
      }
      break;
    }
    case 'system':
      // What somebody typed behind a command of the program stands here.
      if (line.subtype === 'local_command') saying(line.content);
      if (line.subtype === 'away_summary') tell('an agent', line.content);
      if (line.subtype === 'scheduled_task_fire') tell('a program', ...new Set([line.content, line.prompt]));
      break;
    case 'result':
      tell('an agent', ...textsIn(line.result));
      break;
    case 'started':
      tell('a program', line.label);
      break;
    case 'queue-operation':
      if (line.operation !== 'dequeue' && !(line.operation === 'enqueue' && line.content === undefined)) saying(line.content);
      break;
    case 'frame-link':
      tell('a program', line.title);
      break;
    case 'custom-title':
      call(line.customTitle, true);
      break;
    case 'ai-title':
      call(line.aiTitle, false);
      break;
    case 'agent-name':
    case 'last-prompt':
      hold('words');
      break;
    case 'call-started':
      hold('command', line.toolUseId);
      break;
    case 'cost-state':
      hold('usage');
      break;
  }
  if (line.message !== undefined) {
    const message = fieldsOf(line.message);
    const { role, content, usage, id } = message;
    expect(message, MESSAGES.get(line.type));
    must(role === line.type || line.type === 'api-request-blob' && ['user', 'assistant', 'system'].some((one) => one === role));
    saying(content);
    // Nobody saw an agent give one.
    if (role === 'assistant') must(![...found.values()].some(({ is }) => is.endsWith(' given')));
    if (usage !== undefined) {
      expect(usage, USAGE);
      hold('usage', id);
    }
  }
  // Where nothing but usage could be read, the rest may be what was said. In these kinds it may also stand beside words that were read.
  const beside = ['frame-link', 'result', 'started'].some((one) => one === line.type)
    || line.type === 'system' && ['away_summary', 'scheduled_task_fire'].some((one) => one === line.subtype)
    || line.type === 'attachment' && ['task_reminder', 'file'].some((one) => one === fieldsOf(line.attachment).type);
  unread ||= hidden && (beside || [...found.values()].every(({ is }) => is === 'usage'));
  return { holds: { parts: [...found.values()], ...strange ? { strange } : {} }, said, title, ...unread ? { unread } : {} };
}
