import type { Entry, Page, Reach } from '../domain/answer.ts';
import { quote, type Row } from './fence.ts';
import { fromWhere, isAFile, kindOf, NEWEST } from './found.ts';
import { handedLine, reachLines } from './reach.ts';
import { backOf, timesIn, type Times } from './times.ts';

/** So far to the right that no line of a text stands where the time of an entry does. */
const MOVED = 7;

function entryRows({ at, who, name, did, about, back, on, text }: Entry, day: string | undefined, time: string, times: Times): Row[] {
  const head = [name === undefined || !who.startsWith('the person') ? who : 'the person', ...back ? [backOf(back, times)] : [], ...did === undefined ? [] : [did]].join(', ');
  return [...day === undefined ? [] : [[day]], [`${time}  `, ...name === undefined ? [] : [name, ', '], head, ...about ? [': ', about] : [], ...on ? [', goes on'] : []], ...text ? [{ text, moved: MOVED }] : []];
}

/** A page of a conversation or a file, line by line. */
export function pageLines(reach: Reach, page: Page, zone: string, mark: string) {
  const { key, opened, title, computer, from, to, first, last, of, asked, next, keys, entries, kind } = page;
  const times = timesIn(zone);
  const { full, span, day, time } = times;
  const isFile = isAFile(kind);
  const before = first - 1;
  const rows = entries.flatMap((one, n) => isFile ? one.text ? [{ text: one.text, moved: 0 }] : [] : entryRows(one, day(one.at) === day(entries[n - 1]?.at ?? from) ? undefined : day(one.at), time(one.at), times));
  return [
    ...reachLines(reach, zone),
    [kindOf(page).replace(/^./, (first) => first.toUpperCase()), isFile ? `saved ${full(from)}` : span(from, to), fromWhere(computer), key, ...isFile ? [] : [`entries ${first} to ${last} of ${of}`]].join(' · '),
    handedLine(keys),
    '',
    quote(mark, [[title], ...rows]),
    ...kind === 'workspace' ? [NEWEST] : [],
    ...before || next !== undefined ? [''] : [],
    ...before && !isFile ? [`${before} ${before === 1 ? 'entry comes' : 'entries come'} before these: records read ${opened} --before ${before + asked}`] : [],
    ...next === undefined ? [] : [`It goes on: records read --next ${next}`],
  ];
}
