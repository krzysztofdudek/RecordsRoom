import type { Nobodys, NotProposed, Proposed, WaitingThere } from '../domain/older.ts';
import { plain, quote, type Row } from './fence.ts';
import { counted, timesIn } from './times.ts';

const many = (n: number, one: string) => `${counted(n)} ${one}${n === 1 ? '' : 's'}`;
const keep = (n: number) => `${n === 1 ? 'keeps' : 'keep'} waiting`;
const behind = (n: number) => `${counted(n)} ${n === 1 ? 'stays' : 'stay'} behind`;
/** Studio 2, Finch 3 and Halden 1. */
const inARow = (all: string[]) => all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all.join('');
const named = (called: string[]) => called.map(plain).join(' and ');

const partsOf = ({ things }: WaitingThere) => ({ waits: things.filter((one) => !one.stays), left: things.filter((one) => one.stays) });
const NONE = 'No older archive stands on this computer.';
/** How many of each kind wait: 6 conversations and 4 projects. */
function countLine(all: WaitingThere, more = '') {
  const { waits } = partsOf(all);
  const kinds = inARow([...Map.groupBy(waits, ({ kind }) => plain(kind))].map(([kind, { length }]) => many(length, kind)));
  return waits.length ? `${kinds} of ${named(all.called)} ${waits.length === 1 ? 'is' : 'are'} of no known area${more}.` : `Nothing in ${named(all.called)} waits for an area.`;
}

/** What an agent reads: no folder, no title and no computer. */
export function waitingLines(all: WaitingThere, zone: string, mark: string): string[] {
  if (!all.called.length) return [NONE];
  const { waits, left } = partsOf(all);
  const row = ({ kind, id, said }: Nobodys): Row => [`     ${plain(kind)} \u00b7 `, id, said === undefined ? '' : ` \u00b7 ${timesIn(zone).full(said)}`];
  const groups = [...Map.groupBy(waits, ({ group }) => group)].map(([group, its]): Row[] => [[`${group}`.padEnd(5), its[0]!.program ?? 'no program'], ...its.map(row)]);
  return [
    countLine(all, `, in ${many(groups.length, 'group')}`), ...waits.length ? ['A group is one kind of thing, of one folder and one program.', quote(mark, groups.flat())] : [],
    ...left.length ? [`${behind(left.length)} on the person's word:`, quote(mark, left.map(row))] : [],
    ...all.things.length ? [`Look at them in ${named(all.called)} under these ids. Only the person sees folders and titles here.`, 'Then propose: records older whose propose <file>'] : [],
  ];
}

const WHY: Record<NotProposed['why'], (what: string) => string> = {
  form: () => 'it is not in the form {"group":1,"area":"Studio"} or {"id":"session/903","leave":true}',
  group: (what) => `there is no group ${what}`,
  id: (what) => `nothing with the id ${what} waits`,
  twice: (what) => `${what} was named before`,
  shared: (what) => `two things of different kinds have the id ${what}, and the word for one of them would count for both`,
  area: (what) => `no card of ${what} here has this computer bring what an older archive has`,
};
export function proposedLines(said: Proposed): string[] {
  if ('not' in said) return [`Line ${said.not.line} cannot be taken: ${WHY[said.not.why](plain(said.not.what ?? ''))}. The proposal is as it was.`];
  const { areas, stay, of } = said.proposed;
  const each = Object.entries(areas).map(([area, n]) => `${plain(area)} ${counted(n)}`);
  const n = Object.values(areas).reduce((so, one) => so + one, stay);
  return [
    `Proposed for ${counted(n)} of ${counted(of)}: ${[...each, ...stay ? [`left behind ${counted(stay)}`] : []].join(', ')}.${n < of ? ` The other ${n + 1 === of ? 'one' : counted(of - n)} ${keep(of - n)}.` : ''}`,
    'The person looks at it in a terminal of their own: records open older whose',
  ];
}

/** What the person reads: each group with its folder, and what an agent proposed for it. */
export function wholeLines(all: WaitingThere, zone: string, mark: string): string[] {
  if (!all.called.length) return [NONE];
  const { full, day } = timesIn(zone);
  const { waits, left } = partsOf(all);
  const [has, without] = [all.things.filter(({ to }) => to !== undefined), waits.filter(({ to }) => to === undefined)];
  const heads = (some: Nobodys[]) => quote(mark, [...Map.groupBy(some, ({ folder, program, kind, to }) => JSON.stringify([folder, program ?? kind, to])).values()].flatMap((its): Row[] => {
    const { folder, program, kind, to } = its[0]!;
    return [
      [folder ?? 'no folder', ' \u00b7 ', program ?? `${plain(kind)}s`, to === undefined ? '' : ` \u00b7 ${to === null ? `stays behind in ${named(all.called)}` : `to ${plain(to)}`}`],
      ...its.map(({ said, computer, title }): Row => [`  ${said === undefined ? 'no time' : day(said)}`, ...computer ? [', ', computer] : [], ' \u00b7 ', title ?? 'no title']),
    ];
  }));
  return [
    `${countLine(all)}${all.proposed && has.length ? ` For ${counted(has.length)} of them an agent proposed this on ${full(all.proposed.at)}:` : ''}`,
    ...has.length ? [heads(has)] : [],
    ...without.length && has.length ? [`${counted(without.length)} ${without.length === 1 ? 'has' : 'have'} no proposal and ${keep(without.length)}.`] : [],
    ...left.length ? [`${behind(left.length)} in ${named(all.called)}, as you said:`, heads(left.map(({ to: _, ...one }) => one))] : [],
    ...has.length ? ['If all of it is right: records open older whose yes. If not, tell the agent what to change, and look again.']
      : waits.length ? ['Nobody has proposed anything yet. An agent does: records older whose'] : [],
  ];
}

/** What the yes does, above the passphrase. */
export function yesLine({ things }: WaitingThere): string {
  const [stay, rest] = [things.filter(({ to }) => to === null).length, things.filter(({ to, stays }) => to === undefined && !stays).length];
  const gets = inARow([...Map.groupBy(things.flatMap(({ to }) => typeof to === 'string' ? [to] : []), (one) => one)].map(([area, { length }], at) => `${plain(area)} ${at ? '' : 'gets '}${counted(length)}`));
  const others = inARow([...stay ? [behind(stay)] : [], ...rest ? [`${counted(rest)} ${keep(rest)}`] : []]);
  return [gets, others].filter(Boolean).map((one) => `${one}.`).join(' ');
}
export const hearsLine = ({ called }: WaitingThere) => `Noted. ${named(called)} hears it in a minute or two, and what was said in them comes in after that.`;
export const OTHER_NOW = 'The proposal is another one now, and nothing was noted. Look again: records open older whose';
export const TOO_NEW = 'Records Room on this computer has just started. Ask again in a minute.';
export const NOT_THERE = 'Records Room does not run on this computer, or it is of another release. Nothing was changed.';
