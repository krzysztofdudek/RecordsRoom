import type { Waits } from '../../line/offers.ts';

/** More folders than this in one place stand together. */
const APART = 3;
/**
 * A line of the list, and what stands below it. `number` is what the person types for it, and `all` are the conversations that it answers for.
 * `is`: the folders that lie in one `place`, one `folder`, what has `none`, or a single conversation of a folder or of none.
 */
export type Entry = { number: string; is: 'place' | 'folder' | 'none' | 'one'; all: Waits[]; place?: string; folder?: string; left?: string; parts: Entry[] };

type Bare = Omit<Entry, 'number' | 'parts'> & { parts: Bare[] };
const timeOf = ({ at = '' }: Waits) => at;
const newest = (all: Waits[]) => all.map(timeOf).toSorted().at(-1)!;
const inOrder = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const byTime = (all: Waits[]) => all.toSorted((a, b) => inOrder(timeOf(a), timeOf(b)));
/** Those with the most conversations first, and of as many the newest. All else stays in its order, for the person types these numbers later. */
const bySize = (all: Bare[]) => all.toSorted((a, b) => b.all.length - a.all.length || inOrder(newest(b.all), newest(a.all)));
const each = (all: Waits[]): Bare[] => byTime(all).map((one) => ({ is: 'one', all: [one], ...one.folder === undefined ? {} : { folder: one.folder }, parts: [] }));

function gathered(waits: Waits[]): Bare[] {
  const folders = [...Map.groupBy(waits.filter(({ folder }) => folder !== undefined), ({ folder }) => folder!)].map(([folder, all]): Bare => ({ is: 'folder', folder, ...all[0]!.place === undefined ? {} : { place: all[0]!.place }, all: byTime(all), parts: each(all) }));
  const places = [...Map.groupBy(folders, ({ place }) => place)].flatMap(([place, some]): Bare[] =>
    place === undefined || some.length <= APART ? some : [{ is: 'place', place, all: byTime(some.flatMap(({ all }) => all)), parts: bySize(some) }]);
  const none = waits.filter(({ folder }) => folder === undefined);
  return [...bySize(places), ...none.length ? [{ is: 'none' as const, all: byTime(none), parts: each(none) }] : []];
}

const numbered = (all: Bare[], before = ''): Entry[] => all.map((one, n) => ({ ...one, number: `${before}${n + 1}`, parts: numbered(one.parts, `${before}${n + 1}.`) }));

/** The list as the person reads it: what waits, and behind it what they left there, each answer of theirs by itself and the last one first. */
export function entriesOf(waits: Waits[]): Entry[] {
  const left = Map.groupBy(waits.filter((one) => one.left !== undefined), (one) => one.left!);
  return numbered([...gathered(waits.filter((one) => one.left === undefined)), ...[...left].toSorted(([a], [b]) => a < b ? 1 : -1).flatMap(([at, all]) => gathered(all).map((one) => ({ ...one, left: at })))]);
}
export const entryAt = (all: Entry[], number: string): Entry | undefined => all.flatMap((one) => one.number === number ? [one] : number.startsWith(`${one.number}.`) ? entryAt(one.parts, number) ?? [] : [])[0];
/** How many conversations stand in it. One stands there for each file of it, too. */
export const conversationsIn = (all: Waits[]) => new Set(all.map(({ conversation }) => conversation)).size;
/** The clients whose cards name the folder, when that is so for any of them. */
export const clientsIn = (all: Waits[]) => [...new Set(all.flatMap(({ clients = [] }) => clients))];
/** The areas whose cards claim the folder, when that is so for any of them. */
export const claimsIn = (all: Waits[]) => [...new Set(all.flatMap(({ claims = [] }) => claims))];
/** Into which of these areas all of it may go: what a client's card names goes to that client alone, and what two cards claim to one of the two. */
export const areasFor = ({ all }: Entry, into: string[]) => into.filter((area) => all.every(({ clients, claims }) => (!clients || clients.includes(area)) && (!claims || claims.includes(area))));
/** Whether all of it may go to one area: beside a person's own words a client's may lie in the next folder, and what has none may be anybody's. */
export const mayGoTogether = ({ is, all }: Entry) => is !== 'place' && (is !== 'none' || all.length === 1);
