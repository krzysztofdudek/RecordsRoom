import { fieldsOf, fromJson } from '../../json.ts';
import { LOOKED_THROUGH } from './claude.ts';
import { gathering } from './gathered.ts';
import type { Line } from './holds.ts';
import type { Who } from './who.ts';

type Fields = Record<string, unknown>;
const COMMANDS: ReadonlySet<unknown> = new Set(['custom_tool_call', 'function_call', 'image_generation_call', 'local_shell_call', 'tool_search_call', 'web_search_call']);
const RESULTS: ReadonlySet<unknown> = new Set(['custom_tool_call_output', 'function_call_output', 'tool_search_output']);
/** Notes of the program, and what only it can read. */
const QUIET: ReadonlySet<unknown> = new Set(['additional_tools', 'compaction', 'configuration_update', 'context_compaction', 'ghost_snapshot', 'session_meta', 'token_usage_record', 'turn_context', 'world_state']);
/** What these tell stands in an item of its own too, or is a note of the program. */
const EVENTS: ReadonlySet<unknown> = new Set([
  'agent_message', 'agent_reasoning', 'agent_reasoning_raw_content', 'context_compacted', 'entered_review_mode', 'error', 'exec_command_end', 'exited_review_mode', 'image_generation_end', 'item_completed',
  'mcp_tool_call_end', 'patch_apply_end', 'task_complete', 'task_started', 'thread_name_updated', 'thread_rolled_back', 'thread_settings_applied', 'turn_aborted', 'user_message', 'view_image_tool_call', 'warning', 'web_search_end',
]);
/** So the program begins what it tells its agent in the place of the person. */
const OF_THE_PROGRAM = /^\s*(<\/?(environment_context|image|permissions instructions|skill|subagent_notification|turn_aborted|user_instructions)\b|# AGENTS\.md instructions )/;

/** What a line of a conversation of Codex holds and says, or nothing when it is too long to look through. */
export function codexLine(text: string, noted: Who = 'nobody knows who'): Line | undefined {
  if (text.length > LOOKED_THROUGH) return undefined;
  const whole = fieldsOf(fromJson(text));
  const { hold, say, given, wonder, line } = gathering(noted);

  function message({ id, role, content }: Fields) {
    if (role === 'developer' || role === 'system') return;
    if (role !== 'user' && role !== 'assistant') wonder();
    const tell = (words: unknown) => say(words, id, role === 'assistant' ? 'an agent' : typeof words === 'string' && OF_THE_PROGRAM.test(words) ? 'a program' : noted);
    if (typeof content === 'string') return tell(content);
    if (!Array.isArray(content)) return wonder();
    for (const block of content.map(fieldsOf)) {
      switch (block.type) {
        case 'input_text':
        case 'output_text':
        case 'text':
          tell(block.text);
          break;
        case 'refusal':
          tell(block.refusal);
          break;
        case 'input_image':
          hold('picture given', id);
          break;
        case 'input_file':
          given(id);
          break;
        default: wonder();
      }
    }
  }
  function item(its: Fields) {
    const { type, id, call_id: call = id, output } = its;
    if (type === 'message') message(its);
    else if (type === 'reasoning') hold('thinking', id);
    else if (COMMANDS.has(type)) hold('command', call);
    else if (RESULTS.has(type)) {
      hold('result', call);
      if (Array.isArray(output) && output.some((one) => fieldsOf(one).type === 'input_image')) hold('picture taken', call);
    } else if (!QUIET.has(type)) wonder();
  }

  const its = fieldsOf(whole.payload);
  if (whole.type === 'response_item') item(its);
  else if (whole.type === 'event_msg') {
    if (its.type === 'token_count') hold('usage');
    else if (!EVENTS.has(its.type)) wonder();
  } else if (whole.type === 'compacted') say(its.message, undefined, 'an agent');
  // The first files began with a line without a type, and had each item as a line.
  else if (whole.type !== undefined) item(whole);
  else if (whole.record_type !== 'state' && !(typeof whole.id === 'string' && typeof whole.timestamp === 'string')) wonder();
  return line();
}
