import { fieldsOf, fromJson } from '../../json.ts';
import { mayHoldWords } from './claude-forms.ts';
import { LOOKED_THROUGH } from './claude.ts';
import { gathering } from './gathered.ts';
import type { Line } from './holds.ts';
import type { Who } from './who.ts';

const listOf = (said: unknown): unknown[] => Array.isArray(said) ? said : [];
/** These say nothing that a person or an agent wrote. What the program tells its agent is among them, such as the text of a skill. */
const QUIET: ReadonlySet<string> = new Set([
  'abort', 'assistant.turn_end', 'assistant.turn_start', 'instruction.update', 'system.message', 'session.auto_mode_resolved', 'session.binary_asset', 'session.compaction_start', 'session.context_changed',
  'external_tool.completed', 'permissions_changed', 'session.permissions_changed', 'mode_notice_delivered', 'session.mode_notice_delivered',
  ...['turn_started', 'turn_ended', 'model_call_started', 'captured_assignment_context', 'telemetry'].flatMap((name) => [name, `model.${name}`]),
  'session.error', 'session.info', 'session.mode_changed', 'session.model_change', 'session.resume', 'session.snapshot_rewind', 'session.start', 'session.tool_baseline', 'session.truncation', 'session.warning',
]);
const QUIET_KINDS = /^(hook|permission|skill|subagent)\./;
/** Where a message says that it came from here, nobody typed it. */
const OF_THE_PROGRAM = /^(autopilot|schedule|skill|system)(-|$)/;

type Fields = Record<string, unknown>;
/** The questions and answers of what somebody was asked. `known`: it has one of the forms that the program writes. */
function askedIn({ message, question, choices, summary, planContent, content, answer, feedback, action, dismissed, approved }: Fields) {
  const asked = [message, question, ...listOf(choices), summary, planContent];
  const given = [...Object.values(fieldsOf(content)).flat(), answer, feedback];
  const known = [message, question, planContent, content, action, dismissed, approved].some((one) => one !== undefined)
    && !mayHoldWords([...asked, ...given].filter((one) => typeof one !== 'string'));
  return { asked, given, known };
}

/** What a line of a conversation of Copilot holds and says, or nothing when it is too long to look through. */
export function copilotLine(text: string, noted: Who = 'nobody knows who'): Line | undefined {
  if (text.length > LOOKED_THROUGH) return undefined;
  const { type, id, agentId, data } = fieldsOf(fromJson(text));
  const its = fieldsOf(data);
  const { hold, say, given, wonder, line } = gathering(noted);
  const message = typeof its.messageId === 'string' && its.messageId ? its.messageId : id;
  switch (type) {
    case 'user.message': {
      const byProgram = typeof its.source === 'string' && OF_THE_PROGRAM.test(its.source);
      // Another agent wrote what an agent that was sent out is asked.
      say(its.content, message, byProgram ? 'a program' : typeof agentId === 'string' ? 'an agent' : noted);
      if (its.content === undefined) wonder();
      if (listOf(its.attachments).length) given(message);
      break;
    }
    case 'assistant.message':
      // What it asks for stands in a line of its own, once it began.
      if (its.reasoningText || its.reasoningBlocks) hold('thinking', message);
      say(its.content, message, 'an agent');
      break;
    case 'tool.execution_start':
    case 'external_tool.requested':
      hold('command', its.toolCallId);
      break;
    case 'tool.execution_complete':
      hold('result', its.toolCallId);
      break;
    case 'system.notification':
      say(its.content, message, 'a program');
      if (typeof its.content !== 'string' && mayHoldWords(its)) wonder();
      break;
    // The program says whether a person gave the answer. Its own guess, and what another program sent, are nobody's.
    case 'human_response':
    case 'human_response.recorded': {
      const { asked, given, known } = askedIn(fieldsOf(its.response));
      const who: Who = its.actor === 'human_response' && its.predicted !== true ? 'the person, answering' : 'nobody knows who';
      for (const text of asked) if (typeof text === 'string') say(text, its.toolCallId ?? id, 'an agent');
      for (const text of given) if (typeof text === 'string') say(text, its.toolCallId ?? id, who);
      if (!known && mayHoldWords(its)) wonder();
      break;
    }
    case 'session.compaction_complete':
      say(its.summaryContent, id, 'an agent');
      break;
    case 'session.task_complete':
      say(its.summary, id, 'an agent');
      break;
    case 'session.usage_record':
    case 'session.usage_checkpoint':
    case 'session.shutdown':
      hold('usage');
      break;
    default:
      if (typeof type === 'string' && type.startsWith('model.') && !QUIET.has(type)) {
        const { content, reasoningText, reasoningBlocks, ...rest } = its;
        const isThinking = type.includes('reasoning') || Boolean(reasoningText || reasoningBlocks);
        if (isThinking) hold('thinking', message);
        const isWords = type === 'model.message' || type === 'model.response';
        if (isWords && (its.role === undefined || its.role === 'assistant')) {
          say(content, message, 'an agent');
          if (typeof content !== 'string' && mayHoldWords(rest)) wonder();
        } else if (isWords || !type.includes('reasoning')) wonder();
      } else if (typeof type !== 'string' || !QUIET.has(type) && !QUIET_KINDS.test(type)) wonder();
  }
  return line();
}
