import { fieldsOf, fromJson } from '../../json.ts';
import { fits, hides, mayHoldWords } from './claude-forms.ts';
import { LOOKED_THROUGH } from './claude.ts';
import type { Line, Part, Tells } from './holds.ts';
import { ITEMS, NAMED, OWN, ROWS, STEP } from './t3-forms.ts';
import { isByAProgram, type Said, type Who } from './who.ts';
import { isWordless } from './wordless.ts';

type Fields = Record<string, unknown>;
/** A row as T3 keeps it. `id` is its table and its own id there, for two tables may give the same one, and of a thread also its project. */
export type Row = { id: string; row: Fields };
/** What T3 says of a row in another one. `back`: its turn was taken back. `answered`: who answered this box and which way that came, by the message that repeats it. */
export type Beside = { back?: boolean; answered?: unknown };
export const rowText = ({ id, row, back, answered }: Row & Beside) => JSON.stringify({ id, row, ...back ? { back } : {}, ...answered ? { answered } : {} });
export const BOX_ANSWERED = OWN.boxAnswered;

const isText = (said: unknown): said is string => typeof said === 'string';
const listOf = (said: unknown): unknown[] => Array.isArray(said) ? said : [];
const NOBODY: Who = 'nobody knows who';
/** One of these on a message says that a program sent it, though T3 calls it the person's: a schedule, or T3 itself. */
const BY_A_PROGRAM = ['scheduledTaskId', 'idleCompaction', 'notification', 'delegatedCompletion'];
/** One of these says that it came from another thread, or from a script of an agent. */
const FROM_ELSEWHERE = ['senderThreadId', 'linkedSender', 'workflowScript'];
const TYPED: ReadonlySet<unknown> = new Set(['web', 'mobile']);
/** T3 writes this into each message of a thread that moved here from another computer, and gives it no turn. */
const isCopied = (turn: unknown, said: Fields) => !isText(turn) && said.creationSource === 'server';

/** The person's is only what nothing else can have written. Whatever is in doubt is nobody's. */
function writerOf(turn: unknown, said: Fields): Who {
  const has = (names: string[]) => names.some((name) => said[name] !== undefined && said[name] !== null && said[name] !== false);
  if (said.role === 'user' && (isByAProgram(said.text) || said.text === OWN.goesOn)) return 'a program';
  if (said.createdBy === 'agent') return 'an agent';
  if (said.createdBy === 'system') return 'a program';
  if (said.createdBy !== 'user' || said.role !== 'user' || !isText(turn)) return NOBODY;
  if (has(BY_A_PROGRAM)) return 'a program';
  const isTyped = TYPED.has(said.creationSource) || String(said.id).startsWith(OWN.approvalAnswered);
  return !has(FROM_ELSEWHERE) && isTyped && !String(said.text).startsWith(OWN.guest) ? 'the person, typed or pasted' : NOBODY;
}

const QUOTED = /\[[^\]\n]*\]\((t3-citation:[^)\s]*)\)/g;
/** The texts of a message in which passages may be quoted: each passage, and what was said about it and beside it. A quotation of a form that nobody knows stays in the text, and is nobody's. */
function quotedIn(text: string, who: Who): { said: Said[]; known: boolean } {
  const [passages, comments]: string[][] = [[], []];
  const rest = text.replace(QUOTED, (link, address: string) => {
    const query = new URLSearchParams(address.slice(address.indexOf('?')));
    const [quoted, ...more] = query.getAll('text');
    const said = query.getAll('comment');
    if (!quoted || more.length || said.length > 1) return link;
    passages.push(quoted);
    comments.push(...said);
    return '';
  });
  const known = !rest.includes('(t3-citation:');
  const own = [...comments, rest.trim()].filter(Boolean).map((one) => ({ who: known ? who : NOBODY, text: one }));
  return { said: [...passages.map((one): Said => ({ who: who === NOBODY ? who : 'an agent', text: one })), ...own], known };
}

type Found = Pick<Line, 'said'> & { parts: Part[]; known: boolean; unread?: boolean };

/** What was attached. `unread`: words may stand in one of these. */
function attachedIn(attachments: unknown[], id: unknown): Pick<Found, 'parts' | 'known'> & { unread: boolean } {
  const all = attachments.map(fieldsOf);
  return {
    parts: all.map(({ type }) => ({ is: type === 'image' ? 'picture given' : 'document given', ...isText(id) ? { id } : {} })),
    known: all.every(({ type }) => type === 'image' || type === 'file'),
    unread: all.some(({ type, mimeType, name }) => type !== 'image' && !(type === 'file' && isWordless(mimeType, name))),
  };
}

function messageIn(turn: unknown, message: Fields, noted: Who): Found {
  const { id, text, role, context } = message;
  const { records, guest } = fieldsOf(context);
  const { name, text: guests } = fieldsOf(guest);
  const itself = writerOf(turn, message);
  const who = itself === NOBODY ? noted : itself;
  const bare = isText(text) ? text.replace(OWN.effort, '') : '';
  const [isOnlyAttached, isPlan] = [bare === OWN.onlyAttached, bare.startsWith(OWN.plan)];
  // The box has the answer too, and says whose it is.
  const words = isOnlyAttached || String(id).startsWith(OWN.boxAnswered) ? '' : isPlan ? bare.slice(OWN.plan.length) : text;
  const attached = attachedIn(listOf(message.attachments), id);
  const parts: Part[] = [...isOnlyAttached ? [] : [{ is: 'words' as const, ...isText(id) ? { id } : {} }], ...attached.parts];
  let known = attached.known && ['user', 'assistant'].includes(role as string);
  const unread = attached.unread || !isText(text);
  if (isText(guests) && isText(name) && isText(turn)) return { said: [{ who: 'another person', name, text: guests }], parts, known, unread };
  const { said, known: isQuotation } = quotedIn(isText(words) ? words : '', isPlan && who !== NOBODY ? 'an agent' : who);
  for (const record of listOf(records)) {
    const { kind, comment, text: about } = fieldsOf(record);
    known &&= NAMED.has(kind);
    const its = kind === 'preview-annotation' ? comment : kind === 'review-comment' ? about : undefined;
    if (isText(its) && its && !String(text).includes(its)) said.push({ who, text: its });
  }
  return { said, parts, known: known && isQuotation, unread };
}

/** The questions are the agent's, and an answer the person's, unless T3 names the thread of an agent that gave it. Where it names none, the message that repeats the answer may say that an agent gave it, or that it came neither from the browser nor from the telephone. */
function boxIn(turn: unknown, answered: unknown, { id, questions, questionAnswer, answeredBy }: Fields, noted: Who): Found {
  const { answers, attachmentsByQuestionId } = fieldsOf(questionAnswer);
  const beside = Object.values(fieldsOf(attachmentsByQuestionId));
  const attached = attachedIn(beside.flatMap(listOf), id);
  const given = Object.values(fieldsOf(answers)).flatMap((one) => Array.isArray(one) ? one : [one]);
  const asked = listOf(questions).map(fieldsOf);
  const { createdBy = 'user', creationSource = 'web' } = fieldsOf(answered);
  const isAgents = createdBy === 'agent' || answeredBy !== undefined && answeredBy !== null;
  const who: Who = isAgents ? 'an agent' : isText(turn) && createdBy === 'user' && TYPED.has(creationSource) ? 'the person, answering' : noted;
  const texts = asked.map(({ question, options }) => [question, ...listOf(options).map(fieldsOf).flatMap(({ label, description }) => [[label, description].filter(isText).join(': ')])].filter(isText).join('\n'));
  return {
    said: [...texts.map((text): Said => ({ who: 'an agent', text })), ...given.filter(isText).map((text) => ({ who, text }))].filter(({ text }) => text),
    parts: [{ is: 'words', ...isText(id) ? { id } : {} }, ...attached.parts],
    known: attached.known && beside.every(Array.isArray) && asked.every(({ question }) => isText(question)) && given.every(isText),
    unread: attached.unread || !beside.every(Array.isArray),
  };
}

/** The texts of the steps of a list of tasks. `unread`: something in it may hold words that are not among them. */
function stepsIn(steps: unknown) {
  return {
    texts: listOf(steps).map((one) => fieldsOf(one).text),
    unread: steps !== undefined && (!Array.isArray(steps) || steps.some((one) => !isText(fieldsOf(one).text) || hides(one, STEP))),
  };
}

function entryIn(turn: unknown, answered: unknown, entry: Fields, noted: Who): Found {
  const { id, type, messageId } = entry;
  const has = (...names: string[]) => names.some((name) => entry[name] !== undefined && entry[name] !== null);
  const parts = (...all: (Part['is'] | false)[]): Part[] => all.flatMap((is) => is ? [{ is, ...isText(id) ? { id } : {} }] : []);
  const saidBy = (who: Who, ...texts: unknown[]): Said[] => { const text = texts.filter((one) => isText(one) && one).join('\n'); return text ? [{ who, text }] : []; };
  const agents = (...texts: unknown[]) => saidBy('an agent', ...texts);
  switch (type) {
    // The message has these words too.
    case 'user_message':
    case 'assistant_message': return { said: [], parts: [{ is: 'words', ...isText(messageId) ? { id: messageId } : {} }], known: true };
    case 'user_input_request': return boxIn(turn, answered, entry, noted);
    case 'proposed_plan': return { said: agents(entry.markdown), parts: parts('words'), known: true };
    case 'handoff_request': return { said: agents(entry.continuationPrompt), parts: parts('words'), known: true };
    case 'secret_request': return { said: agents(entry.label, entry.reason), parts: parts('words'), known: true };
    case 'link_request': return { said: [...agents(entry.reason, entry.hint), ...saidBy('a program', entry.failure)], parts: parts('words'), known: true };
    case 'feedback_request': {
      const { subject, expected, actual, workaround } = fieldsOf(entry.preview);
      return { said: agents(subject, expected, actual, workaround), parts: parts('words'), known: true };
    }
    // T3 puts it together from what was said in the thread before, the person's words too. They stand under who said them in their own rows.
    case 'handoff': return { said: saidBy('a program', entry.summary), parts: parts('words'), known: true };
    case 'todo_list': {
      const { texts, unread } = stepsIn(entry.steps);
      return { said: agents(entry.explanation, ...texts), parts: parts('words'), known: true, unread };
    }
    case 'reasoning': return { said: [], parts: parts('thinking'), known: true };
    case 'file_search':
    case 'command_execution':
    case 'dynamic_tool':
    case 'file_change':
    case 'subagent':
    case 'web_search': return { said: agents(entry.pattern), parts: parts('command', has('output', 'diffStr', 'result', 'results') && 'result', has('viewedImagePath') && 'picture taken'), known: true };
    default: return { said: [], parts: [], known: true };
  }
}

/** By what T3 calls each of them. */
const PROGRAMS: Record<string, string> = { claudeAgent: 'Claude Code', codex: 'Codex', copilot: 'Copilot' };

const tableOf = (id: unknown) => isText(id) ? id.slice(0, id.indexOf('/')) : '';

/** In a row of these, what is not known may stand beside words that were read. */
const BESIDE_WORDS: ReadonlySet<string> = new Set(['projects', 'context_handoffs', 'plans', 'scheduled_tasks']);
/** These count rows, or join a session to its thread. */
const WORDLESS: ReadonlySet<string> = new Set(['turn_item_ordinal_buckets', 'turn_item_counts', 'thread_item_counts', 'provider_session_bindings']);
/** What T3 keeps in columns, without a payload. */
const IN_COLUMNS: ReadonlySet<string> = new Set(['projects', 'scheduled_tasks']);

/** What the rows of the other tables say. The rest of them is ids, times, states and paths. */
function besideIn(table: string, kept: Fields, noted: Who): Found {
  const id = kept.id ?? kept.task_id ?? kept.project_id;
  const saying = (who: Who, text: unknown): Found => ({ said: isText(text) && text ? [{ who, text }] : [], parts: isText(text) && text ? [{ is: 'words', ...isText(id) ? { id } : {} }] : [], known: true });
  // The names and commands of scripts, and what an extension says of itself, have no form that was seen.
  if (table === 'projects') return { ...saying(noted, kept.title), unread: isText(kept.scripts_json) && kept.scripts_json !== '[]' };
  if (table === 'provider_sessions') return { ...saying(noted, undefined), unread: mayHoldWords(kept.extensionStatuses) };
  // What a schedule sends, nobody typed at that moment.
  if (table === 'scheduled_tasks') return { ...saying('a program', [kept.title, kept.prompt].filter((one) => isText(one) && one).join('\n')), unread: mayHoldWords([kept.gate_script, kept.last_run_error, kept.created_from_json]) };
  if (table === 'plans') {
    const { texts, unread } = stepsIn(kept.steps);
    return { ...saying('an agent', [kept.markdown, kept.explanation, ...texts].filter((one) => isText(one) && one).join('\n')), unread };
  }
  if (table === 'context_transfers') return { ...saying(noted, undefined), unread: mayHoldWords([kept.basePoint, kept.resolution]) };
  // T3 puts the summary together, as it does that of the entry `handoff`.
  return saying('a program', table === 'context_handoffs' ? kept.summaryText : undefined);
}

/** What a row of T3 holds and says, or nothing when it is too long to look through. `noted`: for whom an older archive took whoever wrote it, which counts where T3 does not say it. */
export function rowLine(text: string, noted: Who = NOBODY): Line | undefined {
  if (text.length > LOOKED_THROUGH) return undefined;
  const { id, row, back, answered } = fieldsOf(fromJson(text));
  const { payload_json: payload, run_id: turn, created_at: at, title } = fieldsOf(row);
  const table = tableOf(id);
  if (WORDLESS.has(table) && !mayHoldWords(row)) return { holds: { parts: [] }, said: [] };
  const kept = fieldsOf(IN_COLUMNS.has(table) ? row : fromJson(isText(payload) ? payload : ''));
  const isEntry = table === 'turn_items';
  const native = table === 'provider_threads' ? fieldsOf(kept.nativeThreadRef).nativeId : undefined;
  const program = table === 'provider_threads' && isText(kept.driver) && Object.hasOwn(PROGRAMS, kept.driver) ? PROGRAMS[kept.driver] : undefined;
  const found = isEntry ? entryIn(turn, answered, kept, noted) : table === 'messages' ? messageIn(turn, kept, noted) : besideIn(table, kept, noted);
  // What nobody knows has no form that it could fit.
  const form = isEntry ? ITEMS.get(kept.type) : ROWS.get(table);
  const strange = !found.known || !fits(kept, form);
  const hidden = strange && (!found.known || hides(kept, form));
  return {
    holds: { parts: found.parts, ...strange ? { strange } : {}, ...program === undefined ? {} : { program } },
    said: found.said,
    ...found.unread || hidden && (BESIDE_WORDS.has(table) || !found.parts.length) ? { unread: true } : {},
    ...table === 'threads' && isText(title) ? { title: { text: title, given: kept.titleRenamed === true } } : {},
    ...isText(native) && native ? { native } : {},
    ...back === true ? { back } : {},
    ...table === 'messages' && isText(at) && kept.text ? { same: JSON.stringify([at, kept.text]), ...isCopied(turn, kept) ? { copied: true } : {} } : {},
  };
}

/** Its version is the time that T3 gave it. That of a turn or a question has none of its own, so it is the last moment that it names. */
export function rowTells(text: string): Tells {
  const { id, row } = fieldsOf(fromJson(text));
  const { updated_at, completed_at, resolved_at, requested_at, created_at, payload_json } = fieldsOf(row);
  const { startedAt } = isText(payload_json) && created_at === undefined && requested_at === undefined ? fieldsOf(fromJson(payload_json)) : {};
  const [version] = [updated_at, completed_at, resolved_at, requested_at, created_at].filter(isText);
  const [said] = [created_at, requested_at, startedAt, updated_at].filter(isText);
  return { ...isText(id) ? { id } : {}, version: version ?? '', ...said === undefined ? {} : { said } };
}
