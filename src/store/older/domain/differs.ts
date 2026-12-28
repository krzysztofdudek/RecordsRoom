import { fieldsIn, lineFrom } from './fields.ts';
import { isTakenAway } from './writer.ts';

/**
 * How two lists can differ in a thing. The first are faults, or the person has to agree to them. `waits`: nobody has said yet
 * whose it is. `area by the person`, `left behind` and `apart here alone` have a reason that this archive noted, and only their number has to be right.
 */
export const FAULTS = ['missing', 'waits', 'here although left behind', 'only here', 'doubled', 'bytes', 'rest', 'area', 'time', 'apart there alone', 'apart here without a reason', 'newest or earlier', 'older keys', 'writer', 'no longer the person\'s', 'came back'] as const;
export const KNOWN = ['area by the person', 'left behind', 'apart here alone'] as const;
export type What = typeof FAULTS[number] | typeof KNOWN[number];
export type Differs = { what: What; kind: string; id: string; theirs: string; ours: string; why?: string };
/** Why nothing was compared. `names` are those of the lists that are not there, or are no longer what was written. */
export type Not = { why: 'missing' | 'changed'; theirs: string[]; ours: string[] } | { why: 'one folder' | 'empty' };
/** `isWhole`: the lists here have what is kept apart too. `isShort`: the disk is full, so not all that differs could be written. `byWord`: how many things stand in each area by the person's word. `untimed`: so many here have no time, and stand in no list of some days. `damaged`: before they came. `places`: what became of the tables and folders there. */
export type Compared = { not?: Not; differs: Partial<Record<What, number>>; same: number; isWhole: boolean; isShort?: true; byWord: Record<string, number>; unchecked: Record<string, number>; unread: number; untimed: number; damaged: number; days?: { from: string; to: string }; places: Record<string, number> };

/** Nothing of what was compared is a fault. Something may be left that was not. */
export const isSame = ({ not, isShort, differs, unread }: Compared) => !not && !isShort && !unread && FAULTS.every((what) => !differs[what]);
export const toldOf = ({ what, kind, id, theirs, ours, why }: Differs) => lineFrom(what, kind, id, theirs, ours, why);

const [KIND, ID, NEWEST, AREA, TIME, APART, SIZE, SUM, KEYS, REST] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
type Fields = ReturnType<typeof fieldsIn>;
const bytes = (of: Fields) => `${of(SIZE)} ${of(SUM)}`.trim();
/** By what a text is held against one of the other list. Those that nobody has a partner for go on to the next. */
const LIKE: ((of: Fields) => string)[] = [
  (of) => [NEWEST, AREA, TIME, APART, SIZE, SUM, REST].map(of).join('\t'),
  (of) => [NEWEST, SIZE, SUM].map(of).join('\t'),
  bytes,
  (of) => of(NEWEST),
];
const keysIn = (all: Fields[]) => [...new Set(all.flatMap((of) => of(KEYS).split(' ')).filter(Boolean))].toSorted();

/** Before the id of the thing for which the older archive asked whose it is. That stands in the place of an area on it and on all that hangs on it. */
const WAITS = 'waits:';
/** The lines that both lists have of one thing. What is kept apart in `theirs` has to be left out before, when it is not in `ours`. `reasons`: the lines of otherwise.tsv for it, for a keeping apart that is only empty there is no reason. `words`: what the person said of each id, null when they left it behind. */
export function thingsDiffer(theirs: string[], ours: string[], reasons: string[], words: ReadonlyMap<string, string | null>): Differs[] {
  const isNotedApart = reasons.map(fieldsIn).some((of) => of(2) === 'apart');
  /** The person's word on a line that waits for one: an area, null for left behind, or nothing yet. */
  const wordOn = (its: Fields) => its(AREA).startsWith(WAITS) ? { word: words.get(its(AREA).slice(WAITS.length)) } : undefined;
  const [there, here] = [theirs.map(fieldsIn), ours.map(fieldsIn)];
  const [one] = [...there, ...here];
  const about = { kind: one!(KIND), id: one!(ID) };
  const pairs: [Fields, Fields][] = [];
  const [left, more] = [new Set(there), new Set(here)];
  for (const like of LIKE) {
    // From behind, for the last of them is taken first.
    const waits = Map.groupBy([...more].toReversed(), like);
    for (const its of left) {
      const mine = waits.get(like(its))?.pop();
      if (!mine) continue;
      pairs.push([its, mine]);
      left.delete(its);
      more.delete(mine);
    }
  }
  const often = Map.groupBy(here, bytes);
  const out: Differs[] = [];
  const say = (what: What, theirs: string, ours: string) => { out.push({ what, ...about, theirs, ours }); };
  for (const its of left) {
    const asked = wordOn(its);
    say(!asked || asked.word ? 'missing' : asked.word === null ? 'left behind' : 'waits', bytes(its), '');
  }
  for (const mine of more) say(often.get(bytes(mine))!.length > 1 ? 'doubled' : 'only here', '', bytes(mine));
  for (const [its, mine] of pairs) {
    if (bytes(its) !== bytes(mine)) say('bytes', bytes(its), bytes(mine));
    if (its(REST) !== mine(REST)) say('rest', its(REST), mine(REST));
    const asked = wordOn(its);
    if (its(AREA) !== mine(AREA)) say(asked?.word === null ? 'here although left behind' : asked?.word === mine(AREA) ? 'area by the person' : 'area', its(AREA), mine(AREA));
    if (its(TIME) !== mine(TIME)) say('time', its(TIME), mine(TIME));
    if (its(APART) !== mine(APART)) say(its(APART) ? 'apart there alone' : isNotedApart ? 'apart here alone' : 'apart here without a reason', its(APART), mine(APART));
    if (its(NEWEST) !== mine(NEWEST)) say('newest or earlier', its(NEWEST), mine(NEWEST));
  }
  // Which text of a thing had which key nobody says twice in the same way, and each key opens the whole thing.
  const [asked, known] = [keysIn(there).join(' '), keysIn(here).join(' ')];
  if (there.length && here.length && asked !== known) say('older keys', asked, known);
  return out;
}

/** `otherwise`: the lines that say of this thing why its writer is another one here. */
export function writersDiffer(theirs: string[], ours: string[], otherwise: string[]): Differs[] {
  const [there, here] = [theirs, ours].map((all) => all.map((line) => fieldsIn(line)(2))) as [string[], string[]];
  const [kind, id] = [0, 1].map(fieldsIn([...theirs, ...ours][0]!)) as [string, string];
  if (there.toSorted().join() === here.toSorted().join()) return [];
  const [was = '', is = ''] = [there.find((who) => !here.includes(who)) ?? there[0], here.find((who) => !there.includes(who)) ?? here[0]];
  const reason = otherwise.map(fieldsIn).find((of) => of(2) === 'writer' && of(3) === was && of(4) === is)?.(5);
  // A thing that is missing or doubled stands so in the other list already.
  const isPair = there.length === here.length;
  return [{ what: isPair && isTakenAway(was, is) ? 'no longer the person\'s' : 'writer', kind, id, theirs: there.length ? was : '', ours: here.length ? is : '', why: isPair ? reason ?? 'no reason stands in otherwise.tsv' : 'not as often in both lists' }];
}
