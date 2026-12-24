import { fieldsOf, fromJson } from '../../json.ts';
import { ATTACHMENTS, BLOCKS, FILE, IN_A_RESULT, LINES, MESSAGES, NAMED_FILE, SOURCE, USAGE, fits, type Form } from './claude-forms.ts';
import type { Holds, Kind, Part } from './holds.ts';

type Fields = Record<string, unknown>;
/** A longer line is not looked through. Reading one that is all brackets takes many times its size in memory, and the longest that was seen had 7 million characters. */
export const LOOKED_THROUGH = 4 * 1024 * 1024;

const isText = (said: unknown) => typeof said === 'string';

/** What a line of a conversation of Claude Code holds. */
export function claudeHolds(text: string): Holds {
  if (text.length > LOOKED_THROUGH) return { parts: [], strange: true };
  const line = fieldsOf(fromJson(text));
  const found = new Map<string, Part>();
  let strange = false;
  const expect = (known: boolean) => { strange ||= !known; };
  const hold = (is: Kind, id?: unknown) => {
    const part = typeof id === 'string' ? { is, id } : { is };
    found.set(JSON.stringify(part), part);
  };
  /** The text, or each block. */
  const each = (said: unknown, whole: () => void, one: (block: Fields) => void) => {
    if (isText(said)) whole();
    else if (Array.isArray(said)) for (const block of said) one(fieldsOf(block));
    else expect(false);
  };
  const known = (said: Fields, forms: ReadonlyMap<unknown, Form>) => {
    expect(fits(said, forms.get(said.type)));
    if (said.type === 'image' || said.type === 'document') expect(fits(said.source, SOURCE));
  };

  const block = (said: Fields) => {
    known(said, BLOCKS);
    switch (said.type) {
      case 'text': return hold('words', line.uuid);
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
      case 'document': return hold('document given', line.uuid);
    }
  };
  const said = (content: unknown) => each(content, () => hold('words', line.uuid), block);

  // Only texts: an object may not let itself be made into one.
  expect(fits(line, LINES.get([line.type, line.subtype, line.operation].filter(isText).join('/'))));
  switch (line.type) {
    case 'attachment': {
      const attached = fieldsOf(line.attachment);
      expect(fits(attached, ATTACHMENTS.get(attached.type)));
      if (attached.type === 'queued_command') said(attached.prompt);
      if (attached.type === 'file') {
        expect(fits(attached.content, NAMED_FILE) && fits(fieldsOf(attached.content).file, FILE));
        hold('document given', line.uuid);
      }
      break;
    }
    case 'system':
      // What somebody typed behind a command of the program stands here.
      if (line.subtype === 'local_command') said(line.content);
      break;
    case 'queue-operation':
      if (line.operation !== 'dequeue') said(line.content);
      break;
    case 'last-prompt':
    case 'custom-title':
    case 'ai-title':
    case 'agent-name':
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
    expect(fits(message, MESSAGES.get(line.type)) && (role === line.type || line.type === 'api-request-blob' && ['user', 'assistant', 'system'].some((one) => one === role)));
    said(content);
    // Nobody saw an agent give one.
    if (role === 'assistant') expect(![...found.values()].some(({ is }) => is.endsWith(' given')));
    if (usage !== undefined) {
      expect(fits(usage, USAGE));
      hold('usage', id);
    }
  }
  return { parts: [...found.values()], ...strange ? { strange } : {} };
}
