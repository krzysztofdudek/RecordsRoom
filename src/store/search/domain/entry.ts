import { BY_ID, byWriter, insideOf, isPrintout, kindOfFile, lackOf, lineOf, OLDER, olderFileIn, standOf, whomOf, type Back, type Holds, type Lack, type Said } from '../../../both/conversations/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import { isChanging, isFile, momentOf, textSum, type Numbered } from '../../records/offers.ts';
import { BESIDE, plain, wordsOf } from './words.ts';

/**
 * What the index keeps of a piece. `said` is one text for each who wrote in it. `title` with `given` is the name of the whole
 * conversation from here on, given by a person or by a program. `unread`: something in it could not be read, or all of it, so
 * that is not searched, and it is told: `lacks` says what that is. The rest is as in a line of `both/conversations`.
 */
export type Entry = {
  number: number; source: string; place: string; id: string; version: string; sum: string; names?: string[]; computer: string;
  came: string; at: number; holds?: Holds & { native?: string }; title?: string; given?: boolean; said: Said[]; unread?: true; lacks?: Lack;
  project?: string; back?: Back; same?: string; copied?: true;
};

/** In one number, as the index keeps it: 1 for a turn that the person took back, else the moment, below nothing when another one took its place. */
export const backAsNumber = (back: Back) => back === true ? 1 : (back.why === 'changed' ? -1 : 1) * Date.parse(back.at);
export const backFrom = (number: number): Back => number === 1 ? true : { at: new Date(Math.abs(number)).toISOString(), why: number < 0 ? 'changed' : 'taken back' };

/** In front of the version of what an older archive handed over. What its own source brought comes before it, whatever that one's version is. */
const FROM_OLDER = 'older/';
/** The titles of a conversation, the one that counts first: the newest of a person, else that of a program. An older archive's says nothing against another, and the order in which those came says nothing of which one is newer. */
export const TITLES = `given desc, version like '${FROM_OLDER}%', iif(version like '${FROM_OLDER}%', version, null) desc, number desc`;
const isFromOlder = ({ version }: { version: string }) => version.startsWith(FROM_OLDER);
/** So that 10 comes after 9. */
const rank = (version: string) => version.replace(/\d+/g, (digits) => digits.padStart(20, '0'));

/** An older archive's chat or thread is noted as `in/…`, so a tool's is too, and the two are read as one. */
function asOlderNames(place: string, text: string) {
  const within = fieldsOf(fromJson(text)).in;
  const [from] = fromJson(place) as [string];
  return typeof within === 'string' && within ? JSON.stringify([from, `in/${within}`]) : place;
}

/** What an older archive handed over stands among all else as if its own source had brought it. Without the computer from which it came there, nobody knows that. */
function asItself({ source, place, id, version, sum, computer, text }: Numbered) {
  if (source !== OLDER) return { source, place: BY_ID.has(source) ? asOlderNames(place, text) : place, id, version, sum, computer };
  const from = fieldsOf(fromJson(text)).computer;
  const inside = insideOf(text);
  return { ...standOf({ source, place, id, text }), version: `${FROM_OLDER}${rank(version)}`, sum: inside ? textSum(inside.text) : sum, computer: typeof from === 'string' ? kept(from) : '' };
}

/** A piece has a place for no more writers than these, so the last of them have theirs together, by name. */
function fitting(all: Said[]): Said[] {
  if (all.length <= UNITS) return all;
  const inOrder = [...all.filter(({ name }) => name === undefined), ...all.filter(({ name }) => name !== undefined)];
  const rest = inOrder.slice(UNITS - 1);
  return [...inOrder.slice(0, UNITS - 1), { who: rest.every(({ who }) => who === rest[0]!.who) ? rest[0]!.who : 'nobody knows who', text: rest.map(({ name = '', text }) => `${name}: ${text}`).join('\n\n') }];
}

/** A database cuts a text at a zero byte, and changes half a character. */
const kept = (text: string) => text.toWellFormed().replaceAll('\0', ' ');

/** So many bytes of a file are searched, and the answers name them. */
export const SEARCHED = 1_000_000;
/** The bytes of an older archive's file that may be a text, when they do not stand in the thing itself. */
export function besideIn(piece: Numbered) {
  const { name = '', sum, size = 0 } = olderFileIn(piece) ?? {};
  return sum === undefined || isPrintout(name) || kindOfFile(name) !== 'file' ? undefined : { sum, size };
}

/** What a command or a tool gave back is named in `holds` and gives no words, and neither does what only repeats a message. `beside`: the beginning of the text that `besideIn` named, when it is one. */
export function entryOf(piece: Numbered, beside?: string): Entry {
  const { number, source, id, names, said, came, project, text } = piece;
  const entry = { number, ...asItself(piece), names, came, at: momentOf(said, came), said: [] };
  if (isFile(source)) return { ...entry, title: kept(id), said: [{ who: "the file's words", text: kept(text) }] };
  const line = lineOf(source, text);
  const file = olderFileIn(piece);
  if (file) {
    const its = { ...entry, ...line ? { holds: line.holds } : {}, title: kept(file.name) };
    if (isPrintout(file.name)) return its;
    const words = file.words?.slice(0, SEARCHED) ?? beside;
    if (words === undefined) return { ...its, unread: true, lacks: kindOfFile(file.name) };
    const isLong = file.words === undefined ? (file.size ?? 0) > SEARCHED : file.words.length > SEARCHED;
    return { ...its, said: [{ who: "the file's words", text: kept(words) }], ...isLong ? { unread: true, lacks: 'long' } : {} };
  }
  if (!line) return { ...entry, unread: true, lacks: lackOf(piece, false) };
  const { holds, native, said: all, title, unread, ...about } = line;
  return {
    ...entry, ...about, holds: { ...holds, ...native === undefined ? {} : { native } },
    ...title ? { title: kept(title.text), ...title.given === undefined ? {} : { given: title.given } } : {},
    ...project === undefined ? {} : { project: kept(project) },
    said: fitting(byWriter(all)).map((one) => ({ ...one, text: kept(one.text) })),
    ...unread ? { unread, lacks: lackOf(piece, !holds.strange) } : {},
  };
}

export const DAY = 24 * 60 * 60_000;
/** More writers than one piece has. What each of them said in it is a unit, which is found by itself. */
export const UNITS = 8;
/**
 * The texts of one thing of a source where the id counts within the `from`, in whatever chat or thread each stands: what was
 * taken back comes without one. It is asked with the source, the id and the conversation of one of them.
 */
export const BY_ITS_ID = `conversations.source = ? and things.id = ? and json_extract(place, '$[0]') = (select json_extract(place, '$[0]') from conversations where id = ?) and given is null`;
/** The units of a thing. */
export const ITS = `unit between things.number * ${UNITS} and things.number * ${UNITS} + ${UNITS - 1}`;
export const IS_NOBODYS = `exists (select 1 from units where ${ITS} and who = 'nobody knows who')`;
/** More units than an archive will ever number. With a day before it, the number still is one that JavaScript holds exactly. */
export const NUMBERS = 2 ** 37;
/** Its place in the word index: by the day, so that the latest are found first and a time is a stretch of places, whatever came in first. */
export const placeOf = (at: number, unit: number) => Math.floor(at / DAY) * NUMBERS + unit;
export const unitAt = (place: number) => place % NUMBERS;
const LAST = DAY * 2 ** 15;
/** The places of all that was said from one moment up to and without another, and whether more stands there: the rest of the day of either. `whole`: the places of the days of which all was asked for, none when `first` comes after `last`. */
export function placesWithin(from = 0, to = LAST) {
  const [first, last] = [from, to].map((one) => Math.min(Math.max(one, 0), LAST)) as [number, number];
  return { first: placeOf(first, 0), last: placeOf(last + DAY - 1, 0) - 1, more: first % DAY !== 0 || last % DAY !== 0, whole: { first: placeOf(first + DAY - 1, 0), last: placeOf(last, 0) - 1 } };
}

export type Kind = 'source' | 'computer' | 'project' | 'who' | 'name' | 'collection';
/** A word that nobody can type. */
export const aboutWord = (kind: Kind, value: string) => `${BESIDE}${kind}z${[...plain(value)].map((one) => one.codePointAt(0)!.toString(36).padStart(4, '0')).join('')}`;
/** What a unit is listed under: its words, and beside them what a filter asks for and its sign. */
export function listed({ title, source, place, computer, project, who, name, text, sign }: Pick<Entry, 'source' | 'computer'> & { place?: string; title: string | null; project: string | null; name: string | null; who: Said['who']; text: string; sign: string }) {
  const about = [aboutWord('source', source), aboutWord('computer', computer), aboutWord('who', whomOf(who)), ...project === null ? [] : [aboutWord('project', project)], ...name === null ? [] : [aboutWord('name', name)], ...source === 'collection' && place !== undefined ? [aboutWord('collection', place.slice('collection/'.length))] : []];
  return [[title ?? '', text].flatMap(wordsOf).join(' '), [...about, sign].join(' ')] as const;
}

/** What somebody said in a conversation with an agent. `native`: what the agent's program calls that conversation, as far as it is known. */
export type Saying = { isT3: boolean; native: string[]; at: number; who: Said['who']; words: string };
/** T3 notes when a message was sent, and the program when it took it up, which is later while the agent still works. */
const WHILE_IT_WORKS = 6 * 60 * 60_000;
/** Whether T3 and the agent's program each tell the same words of the same conversation. Where nobody noted that it is the same one, both stand: the person may have said them in a terminal as well. */
export const isSameSaying = (one: Saying, other: Saying) =>
  one.isT3 !== other.isT3 && one.words !== '' && one.words === other.words && one.native.some((name) => other.native.includes(name)) && Math.abs(one.at - other.at) <= WHILE_IT_WORKS;
/** Of two that say the same, whether the first one stands: T3's, unless the program's line alone tells who wrote it. */
export const goesBefore = (one: Saying, other: Saying) => {
  const isNobodys = ({ who }: Saying) => who === 'nobody knows who';
  return isNobodys(one) === isNobodys(other) ? one.isT3 : isNobodys(other);
};

/** 16 letters by chance. The word index leaves out the letters that a word shares with the one before it, so only the last ten stand there for certain. */
export const signFrom = (bytes: Uint8Array) => `${BESIDE}${Array.from(bytes, (one) => String.fromCharCode(97 + one % 26)).join('')}`;
export const SIGN_LETTERS = 16;
export const tailOf = (sign: string) => sign.slice(-10);

/** One of the things that have the same source, place and id. `nobodys`: it has a text of which nobody knows who wrote it. */
export type Twin = { number: number; version: string; sum: string; nobodys?: number };
const lowest = (all: Twin[]) => Math.min(...all.map(({ number }) => number));

/**
 * Which of them are shown, whatever came in first. Of a file, a document and a row of T3 the newest text. Of anything else the highest
 * version, and when two texts came under it, both, for nobody knows which one is right. What an older archive handed over
 * is shown where nothing else came, and in place of the same text when it alone knows who wrote that.
 */
export function shownOf(source: string, all: Twin[]): number[] {
  const older = all.filter(isFromOlder);
  const twins = all.filter((one) => !isFromOlder(one));
  if (older.length && twins.length) {
    return shownOf(source, twins).map((number) => {
      const own = twins.find((one) => one.number === number)!;
      return own.nobodys ? older.find((one) => one.sum === own.sum && !one.nobodys)?.number ?? number : number;
    });
  }
  if (isChanging(source) && twins.length) return [Math.max(...twins.map(({ number }) => number))];
  const versions = all.map(({ version }) => rank(version)).toSorted();
  const top = all.filter(({ version }) => rank(version) === versions.at(-1));
  return [...Map.groupBy(top, ({ sum }) => sum).values()].map(lowest);
}
/** The names of one that is shown: its own, and those of all that it stands for. */
export function namesOf(source: string, twins: (Twin & { names: string[] })[], number: number) {
  const mine = twins.find((one) => one.number === number);
  const beside = twins.filter((one) => one.sum !== mine?.sum && shownOf(source, twins).some((shown) => twins.find((other) => other.number === shown)?.sum === one.sum));
  return [...new Set(twins.filter((one) => !beside.includes(one)).toSorted((a, b) => a.number - b.number).flatMap(({ names }) => names))];
}
