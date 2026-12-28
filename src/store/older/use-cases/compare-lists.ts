import { thingsDiffer, toldOf, writersDiffer, type Compared, type Differs, type Not } from '../domain/differs.ts';
import { byThing, fieldsIn, lineFrom } from '../domain/fields.ts';
import { GIVEN, LEFT } from '../domain/listed.ts';
import type { OlderLists } from '../ports/older-lists.ts';
import { ALL } from './write-lists.ts';

const APART = 5;
const THEIRS = ['things.tsv', 'writers.tsv', 'forgotten.tsv', 'places.tsv'];
const OURS = ['things.tsv', 'writers.tsv', 'otherwise.tsv', 'about.tsv'];
type Group = { thing: string; lines: string[] };

/** The things of both, each with its lines in either, in the order of their bytes. */
function* beside(theirs: Iterable<string>, ours: Iterable<string>): Generator<{ thing: string; theirs: string[]; ours: string[] }> {
  const [a, b] = [byThing(theirs), byThing(ours)];
  const next = (from: Generator<Group>) => { const { value, done } = from.next(); return done ? undefined : value; };
  let [there, here] = [next(a), next(b)];
  while (there || here) {
    const order = !there ? 1 : !here ? -1 : Buffer.compare(Buffer.from(there.thing), Buffer.from(here.thing));
    yield { thing: (order <= 0 ? there : here)!.thing, theirs: order <= 0 ? there!.lines : [], ours: order >= 0 ? here!.lines : [] };
    if (order <= 0) there = next(a);
    if (order >= 0) here = next(b);
  }
}

/** Each line as a group of its own. */
function* oneByOne(lines: Iterable<string>): Generator<Group> { for (const line of lines) yield { thing: line, lines: [line] }; }

/** Of groups that come in the order of their bytes the lines of this one. Whoever asks goes on in the same order. */
function following(groups: Generator<Group>) {
  let next = groups.next();
  return (thing: string) => {
    while (!next.done && Buffer.compare(Buffer.from(next.value.thing), Buffer.from(thing)) < 0) next = groups.next();
    return !next.done && next.value.thing === thing ? next.value.lines : [];
  };
}

/** Why these cannot be compared, for a list that is cut or empty would look like one in which nothing differs. */
function notWhole(ours: OlderLists, theirs: OlderLists): Not | undefined {
  if (ours.place() !== undefined && ours.place() === theirs.place()) return { why: 'one folder' };
  const both = (isWrong: (lists: OlderLists, name: string) => boolean, more: string[]) => ({ theirs: [...THEIRS, ...more].filter((name) => isWrong(theirs, name)), ours: [...OURS, ...more].filter((name) => isWrong(ours, name)) });
  const missing = both((lists, name) => !lists.read(name), [ALL]);
  if (missing.theirs.length || missing.ours.length) return { why: 'missing', ...missing };
  const noted = new Map([ours, theirs].map((lists) => [lists, new Set(lists.read(ALL)!)]));
  const changed = both((lists, name) => { const { lines, sum } = lists.summed(name)!; return !noted.get(lists)!.has(lineFrom(name, `${lines}`, sum)); }, []);
  if (changed.theirs.length || changed.ours.length) return { why: 'changed', ...changed };
  return [ours, theirs].every((lists) => lists.summed('things.tsv')!.lines === 0) ? { why: 'empty' } : undefined;
}

/** Under what the writers of a thing stand together: a line of a meeting has the name of the meeting before its own number. */
const writtenIn = (thing: string) => thing.startsWith('meeting\t') ? thing.replace(/#\d+\t$/, '#') : thing;
const writersOf = (thing: string) => thing.startsWith('meeting\t') ? thing.replace(/\t$/, '#') : thing;

/** Compares the lists of this archive with the four of the older one, and writes each difference, by the name of its thing, into `differences.tsv` beside the first. */
export function compareLists(ours: OlderLists, theirs: OlderLists): Compared {
  const compared: Compared = { differs: {}, same: 0, isWhole: false, byWord: {}, unchecked: {}, unread: 0, untimed: 0, damaged: 0, places: {} };
  const not = notWhole(ours, theirs);
  if (not) return { ...compared, not };
  const about = [...ours.read('about.tsv')!].map(fieldsIn);
  const said = (what: string) => about.filter((of) => of(0) === what);
  for (const of of said('writer not checked')) compared.unchecked[of(1)] = Number(of(2));
  for (const of of said('not readable')) compared.unread = Number(of(2));
  for (const of of said('without a time')) compared.untimed = Number(of(2));
  for (const line of ours.read('otherwise.tsv')!) if (fieldsIn(line)(2) === 'damaged') compared.damaged += 1;
  for (const of of said('days')) compared.days = { from: of(1), to: of(2) };
  const words = new Map<string, string | null>([...said(GIVEN).map((of) => [of(1), of(2)] as const), ...said(LEFT).map((of) => [of(1), null] as const)]);
  const isWhole = said('with what is kept apart').length > 0;
  ours.begin();
  /** In their order whatever sorted them, for a program that knows a language sorts otherwise. */
  const sorted = (name: string) => {
    const sorting = ours.sorting();
    for (const line of theirs.read(name)!) if (line) sorting.put(line);
    return sorting.all();
  };
  const forgotten = [...theirs.read('forgotten.tsv')!].map(fieldsIn);
  const [goneBy, goneSums] = [new Set(forgotten.map((of) => `${of(0)}\t${of(1)}\t`)), new Set(forgotten.map((of) => of(2)).filter(Boolean))];
  /** Of what stands in one of the lists alone, or was left out, nobody compares the writers as well. */
  const setAside = ours.sorting();
  const found = ours.sorting();
  const say = (one: Differs) => {
    compared.differs[one.what] = (compared.differs[one.what] ?? 0) + 1;
    if (one.what === 'area by the person') compared.byWord[one.ours] = (compared.byWord[one.ours] ?? 0) + 1;
    found.put(toldOf(one));
  };

  const reasons = following(byThing(ours.read('otherwise.tsv')!));
  for (const { thing, theirs: there, ours: here } of beside(sorted('things.tsv'), ours.read('things.tsv')!)) {
    const open = there.filter((line) => fieldsIn(line)(APART) === '');
    // What they keep apart is left out, unless it lies here in the open.
    const seen = isWhole || here.length && !open.length ? there : open;
    if (seen.length < there.length || !seen.length || !here.length) setAside.put(writersOf(thing));
    const back = here.map(fieldsIn).find((of) => goneBy.has(thing) || goneSums.has(of(7)));
    if (back) say({ what: 'came back', kind: back(0), id: back(1), theirs: 'forgotten', ours: `${back(6)} ${back(7)}` });
    if (!seen.length && !here.length) continue;
    const differ = thingsDiffer(seen, here, reasons(thing), words);
    for (const one of differ) say(one);
    if (!differ.length) compared.same += 1;
  }
  const [why, aside] = [following(byThing(ours.read('otherwise.tsv')!)), following(oneByOne(setAside.all()))];
  for (const { thing, theirs: there, ours: here } of beside(sorted('writers.tsv'), ours.read('writers.tsv')!)) {
    if (aside(writtenIn(thing)).length) continue;
    for (const one of writersDiffer(there, here, why(thing))) say(one);
  }
  for (const of of [...theirs.read('places.tsv')!].filter(Boolean).map(fieldsIn)) compared.places[of(2)] = (compared.places[of(2)] ?? 0) + 1;
  ours.write('differences.tsv', found.all());
  if (ours.isShort()) {
    ours.drop();
    return { ...compared, isWhole, isShort: true };
  }
  ours.settle();
  return { ...compared, isWhole };
}
