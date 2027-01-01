import type { MayRead } from '../../../both/areas/offers.ts';
import { GONE_PICTURE, lacksLine, noTextLine, smallerLine, pageLines, refused, UNREADABLE, type Entry, type Outside, type Page, type Reach, type Reason } from '../../../both/answers/offers.ts';
import { cutIn, didIn, gaveIn, insideOf, LOOKED_AT, OLDER, olderFileIn, picturesOf, type Did, type Said } from '../../../both/conversations/offers.ts';
import type { Given, Place, Rest } from '../../handing/offers.ts';
import { isBeside, type Numbered, type Reading } from '../../records/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import { isBrought } from '../../../both/line/offers.ts';
import type { Index, Look, Stands, State } from '../../search/offers.ts';
import { wantedFrom, type Asked } from '../domain/asked.ts';
import { lettersOf, partOf, titleOf } from '../domain/part.ts';
import { kindOf, type Found } from './find-words.ts';
import { partOfFile, textOfFile } from './hand-file.ts';

/** So many letters has a page at most, all lines counted. */
export const LONGEST_PAGE = 12_000;
/** The key of a page that goes on, before it has one. */
const NO_KEY_YET = 'ha-next-0000000000';

type Ports = { index: Index; reading: Reading; given: Given };
type Draft = Omit<Page, 'next' | 'keys' | 'entries' | 'last'>;

const outside = (text: string): Outside => ({ outside: text });
/** As its own source gave it. An older archive hands that over inside a thing of its own, and says so of whatever it had in another form. */
function asGiven({ source, text }: Pick<Numbered, 'source' | 'text'>) {
  if (source !== OLDER) return text;
  const { kind, words, original } = fieldsOf(fromJson(text));
  return [original, ...kind === 'line' || kind === 'row' ? [words] : []].find((one) => typeof one === 'string') ?? text;
}
/** The same, in the form in which what an agent did is read. */
const lineIn = ({ source, text }: Pick<Numbered, 'source' | 'text'>) => source === OLDER ? insideOf(text)?.text : text;
const placeOf = ({ id, at, number }: Stands): Place => ({ id, at, number });
const isCall = ({ holds }: Stands) => holds?.parts.some(({ is }) => is === 'command') ?? false;
/** Where the entries behind this place begin. */
const behind = (all: Stands[], { id, at, number }: Place) => {
  const same = all.findIndex((one) => one.id === id);
  if (same >= 0) return same + 1;
  const next = all.findIndex((one) => one.at > at || one.at === at && one.number > number);
  return next < 0 ? all.length : next;
};

/** Puts so many entries on a page as it holds. One that alone is too long ends where the page does. `entriesAt` gives what the entry at this place has, `letters` of which were given before. */
async function fill(reach: Reach, draft: Draft, zone: string, mark: string, count: number, letters: number, entriesAt: (n: number) => Promise<Entry[]>) {
  const pageOf = (entries: Entry[], last: number, next?: string): Page => ({ ...draft, last: draft.first + last, keys: [...new Set([draft.key, ...entries.map(({ key }) => key)])], entries, ...next === undefined ? {} : { next } });
  const linesOf = (page: Page) => pageLines(reach, page, zone, mark);
  const fits = (entries: Entry[]) => linesOf(pageOf(entries, 0, NO_KEY_YET)).join('\n').length <= LONGEST_PAGE;
  let entries: Entry[] = [];
  let [n, given] = [0, 0];
  for (; n < count; n++) {
    const all = await entriesAt(n);
    const more = partOf(all, n ? 0 : letters, Infinity);
    if (fits([...entries, ...more])) {
      entries = [...entries, ...more];
      continue;
    }
    if (n) break;
    let [some, tooMany] = [0, LONGEST_PAGE];
    while (tooMany - some > 1) {
      const middle = Math.floor((some + tooMany) / 2);
      if (fits(partOf(all, letters, middle))) some = middle;
      else tooMany = middle;
    }
    entries = partOf(all, letters, some);
    given = letters + lettersOf(entries);
    break;
  }
  const last = given ? 0 : n - 1;
  return { taken: given ? 0 : n, letters: given, keys: pageOf(entries, last).keys, answer: (next?: string) => { const page = pageOf(entries, last, next); return { ...reach, ...page, lines: linesOf(page) }; } };
}

const sayAll = (program: string | undefined, all: Said[], about: Pick<Entry, 'key' | 'at' | 'back'>) => all.filter(({ text }) => text).map(({ who, name, text }): Entry => {
  const named = who === 'an agent' ? program : name === undefined ? undefined : outside(name);
  return { ...about, who, ...named === undefined ? {} : { name: named }, text: outside(withMarks(text, 'Claude Code')) };
});
/** With a line of ours where T3 cut something out. */
function withMarks(text: string, program: string | undefined, isNamed = false) {
  const { before, after, ...lacks } = cutIn(text, program, isNamed) ?? { before: text, after: '' };
  return 'how' in lacks ? [before, lacksLine(lacks), after].filter(Boolean).join('\n') : text;
}

/** What an agent did, with what came back to it. Those stand in the records alone. */
async function doneIn(reading: Reading, leave: MayRead, source: string, program: string | undefined, entry: Stands, results: Map<string, number>) {
  const calls = entry.holds?.parts.flatMap(({ is, id }) => is === 'command' && id !== undefined ? [id] : []) ?? [];
  const wanted = new Map(calls.flatMap((id) => { const number = results.get(id); return number === undefined || number === entry.number ? [] : [[id, number]]; }));
  const kept = await reading.kept(leave, [entry.number, ...wanted.values()]);
  const found = await reading.pieces(leave, kept);
  const pieces = new Map(found.map((one) => [one.number, 'text' in one ? lineIn(one) : undefined]));
  const own = pieces.get(entry.number);
  if (own === undefined) return [{ did: 'did something', gave: UNREADABLE }];
  const line = await smallerOf(reading, leave, found.find(({ number }) => number === entry.number), kept.find(({ number }) => number === entry.number)?.file);
  return didIn(source, own).map((did): Did => {
    const number = did.id === undefined ? undefined : wanted.get(did.id);
    if (number === undefined) return did;
    const line = pieces.get(number);
    return { ...did, gave: line === undefined ? UNREADABLE : gaveIn(source, line, did.id!) };
  }).map(({ gave = '', named, ...did }, n) => ({ ...did, gave: [withMarks(gave.trimEnd(), source === 't3' ? program : 'Claude Code', named), ...n || line === undefined ? [] : [line]].filter(Boolean).join('\n') }));
}
/** What the person said, with a line for each picture of it that was gone before it was fetched. */
async function withGone(reading: Reading, leave: MayRead, source: string, entry: Stands, all: Said[]): Promise<Said[]> {
  if (source !== 't3' || !all.length || !entry.holds?.parts.some(({ is }) => is === 'picture given')) return all;
  const [piece] = await reading.pieces(leave, await reading.kept(leave, [entry.number]));
  if (!piece || !('text' in piece)) return all;
  const given = new Set(picturesOf(piece.text));
  const lines = piece.files?.flatMap((file) => !isBrought(file) && file.not === 'gone' && given.has(file.of) ? [GONE_PICTURE] : []) ?? [];
  const last = all.at(-1)!;
  return lines.length ? [...all.slice(0, -1), { ...last, text: [last.text, ...lines].filter(Boolean).join('\n') }] : all;
}
/** What is said of a picture that this row looked at, when only a smaller form of it stands. */
async function smallerOf(reading: Reading, leave: MayRead, piece: Awaited<ReturnType<Reading['pieces']>>[number] | undefined, file: string | undefined) {
  if (!piece || !('text' in piece) || piece.source !== 't3' || file === undefined) return undefined;
  const looked = piece.files?.filter(isBrought).find(({ of }) => of === LOOKED_AT);
  const now = looked && await reading.smaller(leave, file, looked.sum);
  return now === undefined ? undefined : smallerLine(now, looked!.size);
}

/**
 * The entries of a conversation that somebody can read, up to the last one that counts, and from where to where they are
 * asked for. `said` holds what stands in as many of these as a page may hold, for a conversation may have millions of letters.
 */
function stretchIn(look: Look, talk: NonNullable<ReturnType<Look['conversation']>>, number: number, isWhole: boolean, { before, after }: { before: number; after?: number }, rest: Rest | undefined) {
  const found = talk.entries();
  const results = new Map(found.flatMap(({ number, holds }) => holds?.parts.flatMap(({ is, id }) => is === 'result' && id !== undefined ? [[id, number] as const] : []) ?? []));
  const entries = found.filter((one) => one.says || isCall(one));
  const all = rest?.end ? entries.slice(0, behind(entries, rest.end)) : entries;
  const place = placeIn(all, number, talk.id, results);
  const own = isWhole ? 0 : Math.max(0, place);
  const start = rest?.after ? behind(all, rest.after) : Math.max(0, own - before);
  const some = all.slice(start, after === undefined ? all.length : own + after + 1);
  const said = new Map<number, Said[]>();
  let letters = 0;
  for (const one of some) {
    if (letters > LONGEST_PAGE + (rest?.letters ?? 0)) break;
    const its = look.said(one.number);
    said.set(one.number, its);
    letters += its.reduce((so, { text }) => so + text.length, 1);
  }
  return { ...talk, all, some: some.slice(0, said.size), start, own, results, said, isShown: isWhole || place >= 0 };
}
/** Where the piece of this number stands, or another text of the same thing in its place. A result stands with its call. */
function placeIn(entries: Stands[], number: number, id: string, results: Map<string, number>) {
  const [same, other] = [entries.findIndex((one) => one.number === number), entries.findIndex((one) => one.id === id)];
  if (same >= 0 || other >= 0) return same >= 0 ? same : other;
  return entries.findIndex(({ holds }) => holds?.parts.some(({ is, id }) => is === 'command' && id !== undefined && results.get(id) === number));
}

/** One thing or a page of its conversation, by its key. */
export async function readPage({ index, reading, given }: Ports, leave: MayRead, { question, zone }: Asked, mark: string, reachOf: (state?: State) => Promise<Reach | Reason>): Promise<Found | Reason> {
  const wanted = wantedFrom(question);
  if (!wanted) return { keys: [], answer: () => refused({ refused: 'no such page' }) };
  const goesOn = 'next' in wanted;
  const rest = goesOn ? await given.goesOn(leave, wanted.next) : undefined;
  const asked = goesOn ? { key: rest?.key ?? '', before: 0, whole: false, exact: rest?.exact ?? false } : wanted;
  const opened = goesOn && !rest ? undefined : await reading.opened(leave, asked.key);
  const [kept] = opened ? await reading.kept(leave, [opened.number]) : [];
  const isWhole = asked.whole || opened?.whole === true;
  const from = 'bytes' in asked ? asked.bytes : undefined;
  // What an older archive handed over may be a file, and that stands for itself, whatever lay in the same folder.
  const [piece] = kept && !opened!.whole && (from !== undefined || isBeside(kept.file)) ? await reading.pieces(leave, [kept]) : [];
  const file = piece && 'text' in piece ? olderFileIn(piece) : undefined;
  const looked = await index.look((look) => {
    const talk = kept?.within === undefined ? undefined : look.conversation(kept.number);
    // One thing alone needs nothing of what stands around it, and that may be thousands of entries.
    return { state: look.state(), talk, stretch: talk && !asked.exact && !file && from === undefined ? stretchIn(look, talk, kept!.number, isWhole, asked, rest) : undefined };
  });
  if (looked === 'failed') return { reason: 'failed' };
  const { state, talk, stretch } = looked === 'no-index' ? { state: undefined, talk: undefined, stretch: undefined } : looked;
  const reach = await reachOf(state);
  if ('reason' in reach) return reach;
  /** The same words for a key that never was, one of another area, and one that is gone. */
  const none = (isPart = reach.looked === 'part'): Found => ({ keys: [], answer: () => refused({ refused: 'no such key', about: goesOn ? wanted.next : asked.key }, isPart) });
  if (!kept) return none();
  if (from !== undefined) {
    if (!piece) return { keys: [], answer: () => refused({ refused: 'no such page' }) };
    const part = 'text' in piece ? await partOfFile(reading, leave, kept.file, piece, asGiven(piece), from) : undefined;
    if (!part) return { reason: 'failed' };
    const { name, size, sum, bytes } = part;
    return { keys: [kept.key], answer: () => ({ ...reach, key: kept.key, name: outside(name), size, sum, bytes: Buffer.from(bytes).toString('base64'), lines: [] }) };
  }
  const page = async (draft: Draft, count: number, entriesAt: (n: number) => Promise<Entry[]>, onward: (taken: number, letters: number) => Rest | undefined): Promise<Found> => {
    const { taken, letters, keys, answer } = await fill(reach, { ...draft, title: titleOf(draft.title) }, zone, mark, count, rest?.letters ?? 0, entriesAt);
    const more = onward(taken, letters);
    return { keys, answer, ...more ? { rest: more } : {} };
  };
  const programOf = talk?.program === undefined ? {} : { with: talk.program };

  if (file && piece && 'text' in piece) {
    const start = rest?.letters ?? 0;
    const found = await textOfFile(reading, leave, kept.file, file, start, LONGEST_PAGE);
    const { source, computer, said, came } = piece;
    const at = said ?? came;
    const text = found?.text ?? (found ? noTextLine(found.kind, found.size, kept.key) : UNREADABLE);
    const draft: Draft = { key: kept.key, opened: kept.key, kind: 'document', source, computer: talk?.computer ?? computer, title: titleOf(outside(file.name)), from: at, to: at, first: 1, of: 1, asked: 0 };
    const { letters, keys, answer } = await fill(reach, draft, zone, mark, 1, 0, async () => [{ key: kept.key, at, who: "the file's words", text: outside(text) }]);
    // Of a file the bytes are counted, so that no page has to read what stands before it.
    const end = start + Buffer.byteLength(letters ? text.slice(0, letters) : text);
    return { keys, answer, ...found?.text !== undefined && end < found.size ? { rest: { key: kept.key, letters: end } } : {} };
  }

  // What an older archive had, and nobody can read or nobody said, still opens by itself.
  if (asked.exact || kept.within === undefined || stretch && !rest && !stretch.isShown && isBeside(kept.file)) {
    const [piece] = await reading.pieces(leave, [kept]);
    if (!piece || !('text' in piece)) return { reason: 'failed' };
    const { id, said, came } = piece;
    const { source, computer } = talk ?? piece;
    const [at, kind, text] = [said ?? came, kindOf(source), asGiven(piece)];
    const entry: Entry = { key: kept.key, at, who: ['conversation', 'other'].includes(kind) ? 'as its source gave it' : "the file's words", text: outside(text) };
    const draft: Draft = { key: kept.key, opened: kept.key, kind, ...programOf, source, computer, title: talk?.title ?? outside(id), from: at, to: at, first: 1, of: 1, asked: 0 };
    return page(draft, 1, async () => [entry], (_, letters) => letters ? { key: kept.key, letters, ...asked.exact ? { exact: true } : {} } : undefined);
  }

  // It came a moment ago, or the index is made again and has not come to it.
  if (!stretch) return none(true);
  const { source, computer, title, program, all, some, start, own, results, said } = stretch;
  // All that was left of it was deleted since the page before.
  if (!some.length) return none();
  const { within } = kept;
  const keys = new Map((await reading.kept(leave, some.map(({ number }) => number))).map((one) => [one.number, one.key]));
  const draft: Draft = {
    key: within, opened: rest ? keys.get(some[0]!.number) ?? within : asked.key, kind: kindOf(source), ...programOf, source, computer, title,
    from: all[0]!.at, to: all.at(-1)!.at, first: start + 1, of: all.length, asked: rest ? 0 : own - start,
  };
  return page(draft, some.length, async (n) => {
    const entry = some[n]!;
    const about = { key: keys.get(entry.number) ?? within, at: entry.at, ...entry.back ? { back: entry.back } : {} };
    const did = isCall(entry) ? await doneIn(reading, leave, source, program, entry, results) : [];
    return [
      ...sayAll(program, await withGone(reading, leave, source, entry, said.get(entry.number)!), about),
      ...did.map(({ did, about: on, text = '', gave }): Entry => ({ ...about, who: 'an agent', ...program === undefined ? {} : { name: program }, did, ...on === undefined ? {} : { about: titleOf(outside(on)) }, ...text || gave ? { text: outside([text, gave].filter(Boolean).join('\n')) } : {} })),
    ];
  }, (taken, letters) => {
    const last = all[start + taken - 1];
    return start + taken < all.length || letters ? { key: within, ...last ? { after: placeOf(last) } : {}, end: placeOf(all.at(-1)!), letters } : undefined;
  });
}
