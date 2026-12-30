import type { Finding, Reach, Result } from '../domain/answer.ts';
import { plain, quote, type Row } from './fence.ts';
import { handedLine, reachLines } from './reach.ts';
import { backOf, dayOf, timesIn, type Times } from './times.ts';

/** So many results are offered when there are more. */
const MORE = [10, 20, 50];
const SOURCES: Record<string, string> = { workspace: 'Workspace file', documents: 'document', mail: 'mail', meetings: 'meeting', calendar: 'calendar', teams: 'Teams', assistant: 'answer', older: 'something from an older archive', 'front-desk': 'Front Desk' };
export const NEWEST = 'This is the newest text of the file. Older ones are in Git.';
export const isAFile = (kind: Result['kind']) => kind === 'workspace' || kind === 'document' || kind === 'collection';
/** What a thing stands in, in words. */
export const kindOf = ({ kind, with: program, source }: Pick<Result, 'kind' | 'with' | 'source'>) => kind === 'conversation' ? `conversation with ${program ?? 'an agent'}` : kind === 'collection' ? `collection ${plain(program ?? '')}`.trimEnd() : SOURCES[source] ?? source;

/** An older archive may not have noted it. */
export const fromWhere = (computer: string) => computer ? `from ${computer}` : 'computer unknown, through an older archive';

function resultLines(result: Result, n: number, mark: string, times: Times) {
  const { full } = times;
  const { who, name, at, computer, back, gone, key, title, text, before, after, without, kind, by = 'words' } = result;
  const isFile = isAFile(kind);
  const how = `by ${by}${without.length ? `, without ${without.map((word) => `"${plain(word)}"`).join(', ')}` : ''}`;
  const head = [`${n}. ${how}`, kindOf(result), who, ...back ? [backOf(back, times)] : [], `${kind === 'collection' ? 'file of ' : isFile ? 'saved ' : ''}${full(at)}`, ...gone ? [`no longer in the folder since ${dayOf(gone.slice(0, 10))}`] : [], fromWhere(computer), key].join(' · ');
  const words: Row[] = [[title, ...name ? [' · ', name] : []], ...before ? [['…']] : [], { text, moved: 0 }, ...after ? [['…']] : []];
  return ['', head, quote(mark, words), ...kind === 'workspace' ? [NEWEST] : []];
}

const WHO: Record<string, string> = { person: 'the person', 'another person': 'another person', agent: 'an agent', program: 'a program', file: 'a file', nobody: 'somebody nobody knows' };
/** What the filters let through, as a part of a sentence. */
function narrowed(filters: Record<string, string>) {
  const day = (said: string) => /^\d{4}-\d\d-\d\d$/.test(said) ? dayOf(said) : plain(said);
  const said: Record<string, (value: string) => string> = {
    name: (one) => `by ${plain(one)}`, who: (one) => `by ${WHO[one] ?? plain(one)}`, source: (one) => `in the source ${plain(one)}`, collection: (one) => `in "${plain(one)}"`, computer: (one) => `from ${plain(one)}`,
    project: (one) => `of the project ${plain(one)}`, day: (one) => `on ${day(one)}`, from: (one) => `since ${day(one)}`, to: (one) => `until ${day(one)}`, 'as-of': (one) => `up to ${day(one)}`,
  };
  return Object.keys(said).flatMap((name) => filters[name] === undefined ? [] : [said[name]!(filters[name])]).join(' ');
}

/** What no search of words ever has here. */
export const leftOutLine = (notes: Reach['notes']) => `Left out: ${[...notes.flatMap((one) => one.note === 'away' ? [one.since === undefined || one.upTo !== undefined || one.isPart ? `part of what is on ${one.computer}` : `what came to ${one.computer} since then`] : []), 'what commands printed (kept, not searched)'].join(', ')}.`;

function emptyLines({ looked, notes }: Reach, { words, filters, leftNothing, results }: Finding) {
  const all = words.map(plain).join(', ');
  const these = words.length === 1 ? 'this word' : 'these words';
  const [only, where] = [narrowed(filters), looked === 'part' ? 'in what could be looked at' : 'here'];
  const nothing = only ? `Nothing ${only}${looked === 'part' ? ` ${where}` : ''}` : `Nothing ${where}`;
  const isClose = results.some(({ by }) => by);
  const first = results.some(({ by }) => !by) ? `${nothing} holds all of these words: ${all}. What follows holds some of them${isClose ? ', or is close in meaning' : ''}.`
    : `${leftNothing.length ? `Something ${where} holds ${these}: ${all}. Nothing ${only} does.` : `${nothing} holds ${these}: ${all}.`}${isClose ? ' What follows is the closest in meaning, and may be about something else.' : ''}`;
  return [first, leftOutLine(notes)];
}

/** An answer to a question for words, line by line. `mark` is what nobody can guess. */
export function foundLines(reach: Reach, finding: Finding, zone: string, mark: string) {
  const { results, more, limit } = finding;
  const times = timesIn(zone);
  const next = MORE.find((one) => one > limit);
  return [
    ...reachLines(reach, zone),
    ...results.some(({ without, by }) => !by && !without.length) ? [] : emptyLines(reach, finding),
    ...results.length ? [handedLine(results.map(({ key }) => key))] : [],
    ...results.flatMap((one, n) => resultLines(one, n + 1, mark, times)),
    ...more ? ['', `There is more: ${next === undefined ? '' : `--limit ${next}, or `}narrow with --who, --name, --source, --from, --to.`] : [],
  ];
}
