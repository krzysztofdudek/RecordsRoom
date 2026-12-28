import type { Areas } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import type { Numbered, ReadingAnew } from '../../records/offers.ts';
import { byThing, fieldsIn, lineFrom } from '../domain/fields.ts';
import { fileOf, foundIn, GIVEN, heldBy, LEFT, noted, type Bytes, type Days, type Written } from '../domain/listed.ts';
import type { OlderLists } from '../ports/older-lists.ts';

/** So many checksums of files are remembered, for many things may name one file. */
const REMEMBERED = 10_000;

/** What one text of a thing has in its line, by its place there. `FILE` stands in the line of a file that hangs on it, and `ITSELF` in one that this archive keeps apart by itself. */
const [KIND, ID, VERSION, AREA, TIME, APART, SIZE, SUM, NAMES, REST, DAY, FILE, ITSELF, NOTED, WRITERS] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const byBytes = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** Of things that are alike in all but their names, one: a thing that came with a further name comes in once more. Those that are alike in all stand as often as they lie here. */
function joined(texts: ((n: number) => string)[]) {
  return [...Map.groupBy(texts, (of) => JSON.stringify([VERSION, AREA, TIME, APART, SIZE, SUM, REST, FILE].map(of))).values()].flatMap((same) => {
    const names = new Set(same.map((of) => of(NAMES)));
    const all = [...new Set([...names].flatMap((one) => one.split(' ')).filter(Boolean))].join(' ');
    return (names.size > 1 ? same.slice(0, 1) : same).map((of) => (n: number) => n === NAMES ? all : of(n));
  });
}

/** What the older archive writes and this one never does. */
const THEIRS = 'places.tsv';
/** By this whoever compares them sees that the others are whole. */
export const ALL = 'lists.tsv';

/**
 * Writes what lies here of an older archive into lists by which it can be compared, read anew from the files, up to the
 * number `upTo`. `names` are those of the areas, by their signs. `withApart` only for the person: without it nothing that is
 * kept apart is opened. `whose` has what the person said of the things that waited for that. `full` when the disk came down to its floor, and `theirs`
 * when lists of the older archive lie in that folder: then all that was there stands.
 */
export async function writeLists({ clock, reading, lists }: { clock: Clock; reading: ReadingAnew; lists: OlderLists }, names: ReadonlyMap<string, string>, { from: first = '', to: end = '~', withApart = false, upTo = Infinity, whose = {} }: Days & { withApart?: boolean; upTo?: number; whose?: Areas }): Promise<Written | 'full' | 'theirs'> {
  const isTheirs = () => lists.read(THEIRS) !== undefined;
  const gone = (why: 'full' | 'theirs') => { lists.drop(); return why; };
  if (isTheirs()) return 'theirs';
  const isSome = first !== '' || end !== '~';
  const from = clock.now();
  lists.begin();
  const [found, wrote, differs] = [lists.sorting(), lists.sorting(), lists.sorting()];
  /** The highest version of each file of lines. An archive has some tens of thousands of them, and a million would not fit into the memory of this program. */
  const files = new Map<string, string>();
  const unchecked = new Map<string, number>();
  const apart = new Map<string, number>();
  const count = (all: Map<string, number>, name: string) => all.set(name, (all.get(name) ?? 0) + 1);
  let unread = 0;
  let untimed = 0;
  let last: string | undefined;

  // What is kept apart comes last. What goes there meanwhile is read twice, and nothing is missed.
  for (const isApart of withApart ? [false, true] : [false]) {
    for (const area of await reading.areas()) {
      const known = new Map<string, Bytes | undefined>();
      // A thing may stand in the open while its file is kept apart, and the other way round.
      const eitherOf = async <T>(look: (isThere: boolean) => Promise<T | undefined>) => await look(isApart) ?? (withApart ? await look(!isApart) : undefined);
      const bytesOf = async (sum: string) => {
        if (!known.has(sum)) {
          if (known.size >= REMEMBERED) known.delete(known.keys().next().value!);
          known.set(sum, await eitherOf((isThere) => reading.attached(area, isThere, sum)));
        }
        return known.get(sum);
      };
      const take = async (piece: Numbered) => {
        const { thing, counted, hang, long } = heldBy(piece);
        // An agent may not hear from the size that a file is kept apart, so this one has what the thing says of it.
        const its = counted && (await bytesOf(counted.sum) ?? (withApart ? undefined : { size: counted.size, sum: `sha256:${counted.sum}` }));
        const hanging: ({ of: string } & Bytes)[] = [];
        for (const { of, sum } of hang) {
          const bytes = await bytesOf(sum);
          if (bytes) hanging.push({ of, ...bytes });
        }
        const fields: Record<string, string> = {};
        for (const { of, sum } of long) {
          const words = await eitherOf((isThere) => reading.words(area, isThere, sum));
          if (words !== undefined) fields[of] = words;
        }
        const { lines, file } = foundIn(piece, names.get(area) ?? area, isApart, { thing, counted: its, hang: hanging, long: fields });
        for (const line of lines) found.put(line);
        if (file && file.version > (files.get(file.name) ?? '')) files.set(file.name, file.version);
        if (!last || piece.came > last) last = piece.came;
      };
      for (const file of await reading.files(area, isApart)) {
        for (let at = 0; ;) {
          const read = await reading.after(area, isApart, file, at);
          if (read === 'damaged') {
            unread += 1;
            break;
          }
          unread += read.unread.filter((number) => number <= upTo).length;
          for (const piece of read.pieces) if (piece.number <= upTo) await take(piece);
          if (lists.isShort()) return gone('full');
          const reached = Math.max(read.pieces.at(-1)?.number ?? 0, read.unread.at(-1) ?? 0);
          if (!reached || reached >= upTo) break;
          at = reached;
        }
      }
    }
  }

  const things = function* () {
    /** The lines of files, until those that sort before them are out. */
    let due: string[] = [];
    for (const { thing, lines } of byThing(found.all())) {
      if (due.length) {
        const isBefore = (line: string) => byBytes(line, thing) < 0;
        yield* due.filter(isBefore);
        due = due.filter((line) => !isBefore(line));
      }
      const texts = joined(lines.map(fieldsIn));
      const highest = texts.at(-1)!(VERSION);
      const out: string[] = [];
      const keptIn = new Set<string>();
      const known = new Set<string>();
      if (isSome && texts.every((of) => !of(DAY))) untimed += 1;
      for (const of of texts) {
        const [kind, id] = [of(KIND), of(ID)];
        const day = of(DAY);
        if (isSome && !(day && day >= first && day < end)) continue;
        if (of(APART)) keptIn.add(of(AREA));
        const inFile = kind === 'line' ? files.get(fileOf(id)) : undefined;
        const isNewest = of(VERSION) === highest && (inFile ?? highest) === highest;
        const name = of(FILE) ? `${id}/file/${of(FILE)}` : id;
        if (of(ITSELF)) known.add(lineFrom(kind, name, 'apart', '', of(APART), of(ITSELF)));
        (of(FILE) ? due : out).push(lineFrom(kind, name, isNewest ? 'newest' : 'earlier', of(AREA), of(TIME), of(APART), of(SIZE), of(SUM), of(FILE) ? '' : of(NAMES), of(REST)));
        if (of(FILE)) continue;
        if (of(NOTED)) differs.put(lineFrom(kind, id, 'damaged', of(NOTED), of(SUM), 'it does not fit the checksum that the older archive noted'));
        if (!isNewest) continue;
        for (const [n, { theirs, ours, why, unchecked: program }] of noted(of(WRITERS)).entries()) {
          const name = kind === 'meeting' ? `${id}#${n + 1}` : id;
          wrote.put(lineFrom(kind, name, ours));
          if (program) count(unchecked, program);
          if (theirs && theirs !== ours) differs.put(lineFrom(kind, name, 'writer', theirs, ours, why ?? ''));
        }
      }
      for (const line of known) differs.put(line);
      for (const area of keptIn) count(apart, area);
      due.sort(byBytes);
      yield* out.toSorted(byBytes);
    }
    yield* due;
  };
  const [listed, written, otherwise] = [lists.write('things.tsv', things()), lists.write('writers.tsv', wrote.all()), lists.write('otherwise.tsv', differs.all())];
  const to = clock.now();
  const each = (what: string, all: Map<string, number>) => [...all].map(([name, n]) => lineFrom(what, name, `${n}`)).toSorted();
  const about = lists.write('about.tsv', [
    lineFrom('read', from, to), ...last === undefined ? [] : [lineFrom('last came', last)], ...isSome ? [lineFrom('days', first, end === '~' ? '' : end)] : [],
    ...withApart ? [lineFrom('with what is kept apart')] : [], ...Object.entries(whose).map(([id, area]) => area === null ? lineFrom(LEFT, id) : lineFrom(GIVEN, id, area)).toSorted(),
    ...each('writer not checked', unchecked), ...unread ? [lineFrom('not readable', '', `${unread}`)] : [], ...untimed ? [lineFrom('without a time', '', `${untimed}`)] : [],
  ]);
  lists.write(ALL, Object.entries({ 'things.tsv': listed, 'writers.tsv': written, 'otherwise.tsv': otherwise, 'about.tsv': about }).map(([name, { lines, sum }]) => lineFrom(name, `${lines}`, sum)).toSorted());
  if (lists.isShort()) return gone('full');
  if (isTheirs()) return gone('theirs');
  lists.settle(ALL);
  return { from, to, ...last === undefined ? {} : { last }, things: listed.lines, writers: written.lines, otherwise: otherwise.lines, unread, ...withApart ? { apart: Object.fromEntries(apart) } : {} };
}
