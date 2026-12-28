import type { Settled, Waits } from '../../line/offers.ts';
import { areasFor, claimsIn, clientsIn, conversationsIn, mayGoTogether, type Entry } from '../domain/waiting.ts';
import { inColumns } from './columns.ts';
import { plain } from './fence.ts';
import { typed } from './ordered.ts';
import { counted, timesIn } from './times.ts';

/** So many of the parts of each entry stand in the list of all, and so many signs of the first words. */
const SHOWN = 3;
const WORDS = 72;
const LIST = 'records open waiting';
/** The widest day without its year, so that the columns of two answers look alike. */
const DAY = '12 November'.length;

const WHY: Record<NonNullable<Waits['why']>, string> = { claimed: 'which two cards claim', unsure: 'which a card may claim', gone: 'gone', 'no-area': 'which no card names', 'no-folder': '' };
const conversations = (n: number) => `${counted(n)} ${n === 1 ? 'conversation' : 'conversations'}`;
const inOneLine = (text: string) => plain(text).replace(/\s+/g, ' ').trim();

/** The first words of a conversation, as far as they fit. `by`: the person said none. */
function wordsOf({ words, by }: Waits) {
  const signs = [...inOneLine(words)];
  return `${by ? `${by} wrote: ` : ''}${signs.length > WORDS ? `${signs.slice(0, WORDS).join('').trimEnd()}…` : signs.join('') || 'nothing that can be read'}`;
}
/** A file by its own name, for its folder stands above it. */
const nameOf = ({ file = '' }: Waits) => inOneLine(file.slice(file.lastIndexOf('/') + 1));
/** One that waits for the sake of a file is no conversation of that folder. */
const itemOf = (one: Waits) => one.of === undefined ? wordsOf(one) : `the file ${nameOf(one)}, named in ${inOneLine(one.of)}: ${wordsOf(one)}`;

/** The days on which they began: `4 December 2026`, `2 to 9 November 2026`, or `3 March to 14 December 2026`. */
function daysOf(all: Waits[], zone: string) {
  const times = all.flatMap(({ at }) => at === undefined ? [] : [at]).toSorted();
  if (!times.length) return '';
  const [first, last] = [times[0]!, times.at(-1)!].map((at) => timesIn(zone).day(at)) as [string, string];
  if (first === last) return `, ${first}`;
  const [from, to] = [first.split(' '), last.split(' ')];
  const same = from[2] !== to[2] ? 3 : from[1] !== to[1] ? 2 : 1;
  return `, ${from.slice(0, same).join(' ')} to ${last}`;
}

/** `Halden and Studio`, or `Halden, Studio and Garden`. */
const listed = (areas: string[], word = 'and') => [areas.slice(0, -1).map(inOneLine).join(', '), areas.slice(-1).map(inOneLine).join('')].filter(Boolean).join(` ${word} `);
const clientsAs = (clients: string[]) => `${clients.length === 1 ? 'the client' : 'the clients'} ${clients.map(inOneLine).join(' and ')}`;
/** Why nobody knows whose this is, and which client's card names the folder all the same. */
const reasonOf = ({ why, clients = [], claims = [] }: Waits) => [...claims.length ? [`which the cards of ${listed(claims)} claim`] : why && WHY[why] ? [WHY[why]] : [], ...clients.length ? [`named on the ${clients.length === 1 ? 'card' : 'cards'} of ${clientsAs(clients)}`] : []].join(', ');
/** The same, when it is the same for all. */
function whyOf(all: Waits[]) {
  const [why, ...more] = new Set(all.map(reasonOf));
  return why === undefined || more.length ? '' : why;
}
const folderOf = ({ folder = '' }: { folder?: string }) => inOneLine(folder);

/** What an entry is, without its number. */
function headOf({ is, all, place = '', folder, left, parts }: Entry, zone: string) {
  const why = whyOf(all);
  const what = is === 'place' ? `${counted(parts.length)} folders in ${inOneLine(place)}${why && `, ${why.replace(/^gone/, 'all gone')}`}`
    : folder === undefined ? 'without a folder' : `${folderOf({ folder })}${why && `, ${why}`}`;
  return `${what} · ${conversations(conversationsIn(all))}${daysOf(all, zone)}${left === undefined ? '' : ` · left here on ${timesIn(zone).day(left)}`}`;
}

/** What stands below an entry, one line for each part. In a place each folder has its name there, and more only when they are not all alike. */
function partRows({ is, all, place = '', parts }: Entry): string[][] {
  if (is !== 'place') return parts.map(({ number, all }) => [number, itemOf(all[0]!)]);
  const isAlike = whyOf(all) !== '';
  return parts.map(({ number, folder = '', all }) => {
    const [name, why, n] = [folder.startsWith(`${place}/`) ? folder.slice(place.length + 1) : folder.replace(/^\/(?=.)/, ''), whyOf(all), conversationsIn(all)];
    return [number, `${inOneLine(name)}${isAlike || !why ? '' : `, ${why}`}${n === 1 ? '' : `, ${conversations(n)}`}`, itemOf(all[0]!)];
  });
}

/** What the person can type now, by the first entry that each word fits. */
function hintsOf(entries: Entry[], into: string[]) {
  const flat = [...entries, ...entries.flatMap(({ parts }) => parts)];
  const [mayGo, stays] = [flat.filter((one) => mayGoTogether(one) && areasFor(one, into).length > 0), entries.find(({ left }) => left === undefined)];
  const first = mayGo.find((one) => one.is === 'folder') ?? mayGo[0];
  return [
    ...first ? [`Give ${first.is === 'folder' ? 'a folder' : 'a conversation'} to an area: ${LIST} ${first.number} ${typed(areasFor(first, into)[0]!)}`] : [],
    ...stays ? [`Leave something here for good: ${LIST} ${stays.number} stay`] : [],
  ];
}

type Told = { on: string; zone: string };
/** All that waits, or one entry of it with everything that stands in it. */
export function waitsLines(entries: Entry[], { into, moved, isPart }: { into: string[]; moved: number; isPart?: true }, { on, zone }: Told, only?: Entry): string[] {
  const here = plain(on);
  const waiting = entries.filter(({ left }) => left === undefined);
  const n = conversationsIn(waiting.flatMap(({ all }) => all));
  const first = n ? [`${conversations(n)} ${n === 1 ? 'waits' : 'wait'} on ${here}, because nobody knows whose ${n === 1 ? 'it is' : 'they are'}.`]
    : [isPart ? `Nothing that was read on ${here} so far waits for a word of yours, but not everything was read yet. Ask the same again later.` : `Nothing on ${here} waits for a word of yours.`];
  const others = moved ? [`${n ? `${counted(moved)} more` : conversations(moved)} went from one project to another, and nobody can settle ${moved === 1 ? 'that' : 'those'} yet: records check`] : [];
  const listed = only ? [only] : entries;
  const wide = Math.max(...listed.map(({ number }) => number.length)) + 3;
  const each = listed.flatMap((entry) => {
    const more = only ? 0 : entry.parts.length - SHOWN;
    const rows = inColumns(partRows(more > 0 ? { ...entry, parts: entry.parts.slice(0, SHOWN) } : entry)).map((row) => `      ${row}`);
    return [`${entry.number.padEnd(wide)}${headOf(entry, zone)}`, ...entry.is === 'one' ? [`      ${itemOf(entry.all[0]!)}`] : rows, ...more > 0 ? [`      and ${counted(more)} more: ${LIST} ${entry.number}`] : []];
  });
  const hints = hintsOf(listed, into);
  return [...only ? [] : [...first, ...others], ...!only && each.length ? [''] : [], ...each, ...hints.length ? ['', ...hints] : []];
}

/** The conversations one below the other, each with its day, its program and its first words. */
function rowsOf(all: Waits[], now: string, zone: string) {
  const { day } = timesIn(zone);
  const year = day(now).slice(-5);
  const dayed = (at: string) => day(at).endsWith(year) ? day(at).slice(0, -5) : day(at);
  return inColumns(all.map((one) => [`  ${one.at === undefined ? '' : dayed(one.at)}`.padEnd(DAY + 2), inOneLine(one.program), wordsOf(one)]));
}

/** What the person says yes to: that these go to an area, or without one that they stay for good. `store` is the computer of the archive, and nothing when that is this one. */
export function settleLines(entry: Entry, area: string | undefined, now: string, { on, zone, store }: Told & { store?: string }): string[] {
  const [here, archive] = [plain(on), store === undefined ? 'The archive' : plain(store)];
  const [own, files] = [entry.all.filter(({ of }) => of === undefined), entry.all.filter(({ of }) => of !== undefined)];
  const n = own.length;
  const isOne = n === 1;
  const where = entry.is === 'place' ? ` from ${inOneLine(entry.place ?? '')}` : entry.folder === undefined ? ' without a folder' : ` from ${folderOf(entry)}`;
  const these = `${isOne ? 'This conversation' : `These ${conversations(n)}`}${where}`;
  const it = isOne ? 'it' : 'them';
  const later = entry.is === 'place' ? 'one of these folders' : entry.folder === undefined ? isOne ? 'it' : 'one of them' : entry.is === 'folder' ? 'this folder' : 'it';
  const ofFiles = [...Map.groupBy(files, ({ of }) => of!)].flatMap(([its, all]) => {
    const each = [...Map.groupBy(all, ({ conversation }) => conversation).values()];
    const [one, those] = [each.length === 1, all.length === 1 ? 'that file' : 'these files'];
    const how = its === area ? `with ${those}` : `without ${those}, and ${all.length === 1 ? 'the file' : 'the files'} cannot go there later`;
    const rows = rowsOf(each.map(([first]) => first!), now, zone);
    return [
      `${conversations(each.length)} of ${inOneLine(its)} ${one ? 'waits' : 'wait'} here, because ${one ? 'it names' : 'they name'} ${all.length === 1 ? 'a file' : `${counted(all.length)} files`}${where}. ${one ? 'It goes' : 'They go'} to ${inOneLine(its)} ${how}:`,
      ...rows.flatMap((row, n) => [row, ...each[n]!.map((file) => `      ${entry.is === 'place' ? inOneLine(file.file ?? '') : nameOf(file)}`)]),
    ];
  });
  const ofOwn = !n ? [] : area === undefined
    ? [`${these} ${isOne ? 'stays' : 'stay'} on ${here} for good. ${archive} never gets ${it}, and no agent finds ${it}.`, `Nothing is deleted. You can still give ${later} to an area later.`]
    : [`${these} ${isOne ? 'goes' : 'go'} to ${plain(area)}, and all agents of ${plain(area)} can find ${it} then:`, ...rowsOf(own, now, zone)];
  return [...ofOwn, ...ofFiles, 'Type the passphrase again to say yes, or press Enter to leave it:'];
}

const LET = ({ on, store }: { on: string; store?: string }, area: string) => `${store === undefined ? 'The archive' : plain(store)} does not let ${plain(on)} bring for ${plain(area)}, so nothing was noted.`;
/** Why an answer cannot be taken as it was typed, or nothing. */
export function notSettled(entry: Entry, area: string, into: string[], about: { on: string; store?: string }): string[] | undefined {
  const [clients, claims] = [clientsIn(entry.all), claimsIn(entry.all)];
  if (mayGoTogether(entry) && claims.length && !areasFor(entry, [area]).length) return [`Nothing was noted. The cards of ${listed(claims)} claim this folder, so it goes to ${listed(claims, 'or')}, or stays here.`];
  if (mayGoTogether(entry) && clients.length && !areasFor(entry, [area]).length) return [`Nothing was noted. The ${clients.length === 1 ? 'card' : 'cards'} of ${clientsAs(clients)} ${clients.length === 1 ? 'names' : 'name'} this folder, so it goes to ${clients.map(inOneLine).join(' or ')} or stays here.`];
  if (mayGoTogether(entry)) return into.includes(area) ? undefined : [LET(about, area)];
  const what = entry.is === 'place' ? `${counted(entry.parts.length)} folders` : `${conversations(entry.all.length)} without a folder`;
  return [`Nothing was noted. These are ${what}, and a client's work may lie in one of them. Give one at a time, such as: ${LIST} ${entry.parts[Math.min(SHOWN, entry.parts.length) - 1]!.number} ${typed(area)}`];
}
/** What came of the yes. */
export function settledLines(settled: Settled, { all }: Entry, area: string | undefined, about: { on: string; store?: string }): string[] {
  const isOne = conversationsIn(all) === 1;
  switch (settled) {
    case 'noted': return [area === undefined ? `Noted. Nobody is asked about ${isOne ? 'it' : 'them'} any more.` : `Noted. ${isOne ? 'It comes' : 'They come'} in within a few minutes.`];
    case 'full': return [`Nothing was noted, because the disk of ${plain(about.on)} is full.`];
    case 'not let': return [LET(about, area ?? '')];
    case 'not shown':
    case "a client's":
    case 'many folders': return [`What waits on ${plain(about.on)} has changed meanwhile, and nothing was noted. Look once more: ${LIST}`];
  }
}
export const noEntry = (number: string) => [`Nothing in the list has the number ${plain(number)}. Look once more: ${LIST}`];
