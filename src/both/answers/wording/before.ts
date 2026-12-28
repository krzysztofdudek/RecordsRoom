import type { Asking, Quoted, Reach } from '../domain/answer.ts';
import { plain, quote, type Row } from './fence.ts';
import { fromWhere, isAFile, kindOf, leftOutLine, NEWEST } from './found.ts';
import { handedLine, reachLines } from './reach.ts';
import { backOf, timesIn, type Times } from './times.ts';

const FROM: Record<string, string> = { agent: 'an agent', 'an agent': 'an agent', 'another person': 'another person' };

function quotedLines(result: Quoted, n: number, mark: string, times: Times) {
  const { full } = times;
  const { who, name, at, computer, back, key, title, text, before, after, without, kind, beforeIt } = result;
  const isFile = isAFile(kind);
  const lacks = without.length ? [`without ${without.map((word) => `"${plain(word)}"`).join(', ')}`] : [];
  const head = [`${n}. ${kindOf(result)}`, who, ...lacks, ...back ? [backOf(back, times)] : [], `${isFile ? 'saved ' : ''}${full(at)}`, fromWhere(computer), key].join(' · ');
  const replied: Row[] = beforeIt ? [['Before it, ', beforeIt.name ?? beforeIt.with ?? FROM[beforeIt.who] ?? beforeIt.who, ': ', beforeIt.text]] : [];
  const words: Row[] = [[title, ...name ? [' · ', name] : []], ...replied, ...before ? [['…']] : [], { text, moved: 0 }, ...after ? [['…']] : []];
  return ['', head, quote(mark, words), ...kind === 'workspace' ? [NEWEST] : []];
}

/** The line under the first heading. */
function saidLine({ words, notLookedFor, isOneWord, first, count, stopped }: Asking, { looked, notes }: Reach, isNothingClose: boolean) {
  const these = words.map(plain).join(', ');
  const skipped = notLookedFor.length ? ` Not looked for: ${notLookedFor.map(plain).join(', ')}.` : '';
  if (isOneWord) return [`One word alone is not looked for here: ${these}. What holds it stands below.${skipped}`];
  const older = stopped === 'late' ? ' Older ones may hold these words too.' : '';
  if (stopped && !count) return [`Not all could be looked at in time.${older}${skipped}`];
  if (stopped) return [`${first.length} of more than ${count} that hold these words.${older} The others: records find.${skipped}`];
  if (count > first.length) return [`${first.length} of ${count} that hold these words. The others: records find.${skipped}`];
  if (count) return [`${count} ${count === 1 ? 'holds' : 'hold'} these words: ${these}. The newest first.${skipped}`];
  const where = looked === 'part' ? 'in what could be looked at' : 'here';
  return [`No answer with these words ${where}${isNothingClose ? ', and nothing close.' : `: ${these}.`}${skipped}`, leftOutLine(notes)];
}

/** An answer to `before-you-ask`, line by line. Its two headings never mix. */
export function beforeLines(reach: Reach, asking: Asking, zone: string, mark: string) {
  const { first, closest, also, stopped } = asking;
  // After a stop by time an older one here may hold every word.
  const kind = stopped === 'late' ? 'There was no time to look whether older ones here hold all the words.' : 'In other words, or about something else.';
  const times = timesIn(zone);
  const keys = [...first, ...closest].map(({ key }) => key);
  return [
    ...reachLines(reach, zone),
    ...keys.length ? [handedLine(keys)] : [],
    '', 'WHAT THEY SAID ABOUT THIS',
    ...saidLine(asking, reach, !closest.length),
    ...first.flatMap((one, n) => quotedLines(one, n + 1, mark, times)),
    ...closest.length ? ['', 'CLOSEST', kind, ...closest.flatMap((one, n) => quotedLines(one, first.length + n + 1, mark, times))] : [],
    '', ...keys.length ? ['This is what was said, and when. What holds now stands in the Workspace.'] : [],
    `${also.length ? `Your question also says: ${also.map(plain).join(', ')}. ` : ''}If this does not settle it, ask them.`,
  ];
}
