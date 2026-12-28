import { counted, timesIn } from '../../../both/answers/offers.ts';
import { FAULTS, isSame, KNOWN, type Compared, type Not, type What } from '../domain/differs.ts';
import type { Written } from '../domain/listed.ts';

const things = (n: number) => `${counted(n)} ${n === 1 ? 'thing' : 'things'}`;
const lines = (n: number) => `${counted(n).padStart(12)} ${n === 1 ? 'line' : 'lines'}`;
const each = (all: Record<string, number>) => Object.entries(all).map(([name, n]) => `${counted(n)} ${name}`).join(', ');

/** The same whether there is any or not, for an agent reads it. */
const ONLY_THE_PERSON = 'What is kept apart, if there is any, and whether a file is gone from the disk, only the person can compare: records open older lists <folder>';
const GIB = 1024 ** 3;
/** What stands there instead of lists. `floor`: so many bytes stay free on that disk. */
export const notWritten = (why: 'full' | 'theirs', floor: number) => why === 'full'
  ? `Nothing was written, because fewer than ${counted(floor / GIB)} GiB are free on the disk with that folder. Lists from before stand as they were.`
  : 'Nothing was written, because lists of the older archive lie in that folder.';
const unreadLine = (n: number) => `${things(n)}${n === 1 ? ' or file' : ' or files'} of the archive here cannot be read, and what was in ${n === 1 ? 'it' : 'them'} stands in no list.`;

export function writtenLines({ from, to, last, things: all, writers, otherwise, unread, apart }: Written, zone: string) {
  const { full, span } = timesIn(zone);
  return [
    `Read anew on ${span(from, to)}.${last === undefined ? '' : ` The last thing came from the older archive on ${full(last)}.`}`,
    `  things.tsv    ${lines(all)}, one for each text of each thing that came, and for each file beside one`,
    `  writers.tsv   ${lines(writers)}, who wrote each message`,
    `  otherwise.tsv ${lines(otherwise)}, what is read otherwise here, or was damaged before it came`,
    ...unread ? [unreadLine(unread)] : [],
    ...apart ? [`Kept apart are ${counted(Object.values(apart).reduce((so, n) => so + n, 0))} of these things${Object.keys(apart).length ? `: ${Object.entries(apart).map(([area, n]) => `${area} ${counted(n)}`).join(', ')}` : ''}`] : [],
    'Now let the older archive write its own: things.tsv, writers.tsv, forgotten.tsv, places.tsv and lists.tsv. Then compare them.',
    ...apart ? [] : [ONLY_THE_PERSON],
  ];
}

const SAID: Record<What, string> = {
  missing: 'missing here', waits: 'missing here, because nobody has said yet whose they are', 'here although left behind': 'here, although they were left behind there', 'only here': 'only here', doubled: 'doubled in one of them',
  bytes: 'with another size or checksum', rest: 'with another title, folder or other field', area: 'in another area', time: 'with another time', 'apart there alone': 'kept apart there and not here', 'apart here without a reason': 'kept apart here and not there, and nothing here says why', 'newest or earlier': 'the newest in one and an earlier one in the other',
  'older keys': 'with other older keys', writer: 'with another writer', 'no longer the person\'s': "the person's there and not here. Each needs the person's yes", 'came back': 'here, although they were forgotten there',
  'area by the person': "in an area here and in none there, by the person's word", 'left behind': "left behind there, by the person's word", 'apart here alone': 'kept apart here and not there: an ID number stands in them',
};

const WRITERS: Record<string, string> = { row: 'rows of T3', message: 'messages', mail: 'mails', answer: 'answers', meeting: 'lines of meetings' };
const several = (all: Record<string, number>) => Object.entries(all).map(([name, n]) => `${name} ${counted(n)}`).join(', ');

function notLines(not: Not) {
  if (!('ours' in not)) return [`Nothing was compared. ${not.why === 'empty' ? 'No list holds a thing' : 'Both folders are the same one'}.`];
  return [`Nothing was compared. These lists are ${not.why === 'missing' ? 'missing' : 'not as they were written'}:`, ...not.theirs.map((name) => `  ${name} of the older archive`), ...not.ours.map((name) => `  ${name} of this archive`)];
}

/** `floor`: so many bytes stay free on the disk with the lists. */
export function comparedLines(compared: Compared, floor: number) {
  const { not, isShort, differs, same, isWhole, byWord, unchecked, unread, untimed, damaged, days, places } = compared;
  if (not) return notLines(not);
  if (isShort) return [notWritten('full', floor)];
  // Said of all of them, whether anything is kept apart here or not.
  const said = (what: What) => `${SAID[what]}${!isWhole && what === 'missing' ? ', or only the person can compare them' : ''}${what === 'area by the person' ? `: ${several(byWord)}` : ''}`;
  const told = (all: readonly What[]) => all.flatMap((what) => differs[what] ? [`  ${counted(differs[what]).padStart(9)}  ${said(what)}`] : []);
  const [faults, known] = [told(FAULTS), told(KNOWN)];
  const nobodys = Object.values(unchecked).reduce((so, n) => so + n, 0);
  return [
    ...days ? [days.from && days.to ? `Only the days from ${days.from} to ${days.to}, without the last.` : days.from ? `Only the days from ${days.from} on.` : `Only the days before ${days.to}.`] : [],
    ...untimed ? [`${things(untimed)} here ${untimed === 1 ? 'has no time, so it stands' : 'have no time, so they stand'} outside this comparison.`] : [],
    `The same in both: ${things(same)}.`,
    ...faults.length ? ['What differs:', ...faults] : [],
    ...known.length ? ['What differs for a known reason. Check each number:', ...known] : [],
    ...faults.length || known.length ? ['Each stands in differences.tsv.'] : [],
    ...nobodys ? [`Nobody could check who wrote ${counted(nobodys)} ${nobodys === 1 ? 'message' : 'messages'}, because nothing here says it: ${several(Object.fromEntries(Object.entries(unchecked).map(([name, n]) => [WRITERS[name] ?? name, n])))}.`] : [],
    ...damaged ? [`${things(damaged)} ${damaged === 1 ? 'was damaged before it came. It stands' : 'were damaged before they came. They stand'} in otherwise.tsv.`] : [],
    ...unread ? [unreadLine(unread)] : [],
    ...Object.keys(places).length ? [`Tables and folders there: ${each(places)}.${places['left behind'] ? " What is left behind needs the person's yes." : ''}`] : [],
    ...isSame(compared) && isWhole ? [`Nothing else differs${days ? ' on these days' : ''}.`] : [],
    isWhole ? 'These lists name what is kept apart. Delete both folders once the numbers are noted.' : ONLY_THE_PERSON,
  ];
}
