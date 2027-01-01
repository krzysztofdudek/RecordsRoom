import { beginningOf, dayIn } from '../../../both/time/offers.ts';
import type { Count } from '../../records/offers.ts';

/**
 * One file of a night. `once`: it never changes, and lies there by its checksum. `seen`: by which its original is known again
 * without being read. `counts`: what it holds, and `gone` what was taken out of it for a reason. `older`: the original cannot be read, so this is what the night before had of it.
 * `unread`: so many things in it are not what was written.
 */
export type Kept = { path: string; sum: string; size: number; once?: true; seen?: string; older?: true; unread?: number; records?: { area: string; file: string }; counts?: Count[]; gone?: Count[] };
/** One that cannot be read, and no night before has it. */
export type Lost = { path: string; lost: true; records?: { area: string; file: string } };
/** `at`: when it was begun, so it has everything that was here by then, but for what is `lost`. `nr`: which night of the archive it is, counted and not told by the clock. */
export type Night = { at: string; nr?: number; files: Kept[]; lost?: Lost[] };
/** What stands beside the areas, and nobody can make again: what the archive noted of itself, and what the person ordered. */
export type Own = 'state' | 'orders';
/** Those of them that cannot be read or are gone, and the night that has them whole, when there is one. */
export type Broken = { files: Own[]; night?: Night };
/** `away`: the folder that somebody named for the copies is not there. */
export type Failure = 'full' | 'failed' | 'away';
/** What became of the last night. `begun`: nobody was there to say. */
export type Tried = { at: string; how: 'begun' | 'good' | 'lacks' | Failure };
/**
 * The last night that counted, and what it held. This stands beside the archive, so that a copy whose listing is gone too does not
 * pass for the first one. `safe`: the number of this night, when it is whole, so that a computer may let go of what was here before
 * it. `gap`: the name of the last time something may have been lost, by a night that was not whole or lacked something.
 * `waits`: a night lacked something, and nobody said yes to it.
 */
export type Held = { at: string; counts: Count[]; safe?: number; gap?: string; waits?: true };
/** Going back to the copy of a moment, `at` which moment somebody asked for that, or it was done. `damaged`: a file of the copy is not what was written. `only`: these went back, and nothing else. */
export type Back = { to: string; at: string; how: 'asked' | 'done' | 'damaged' | Failure; only?: Own[] };
/** `life`: another name than before says that the archive went back, so it may hold less than it said. It has none before that. */
/** `begun`: so many nights were begun. */
export type Noted = { tried?: Tried; held?: Held; back?: Back; life?: string; begun?: number };

/** Whether a night has everything of what was here when it began: no file of it is lost, older or not what was written. */
export const isWhole = ({ files, lost = [] }: Pick<Night, 'files' | 'lost'>) => !lost.length && !files.some(({ older, unread }) => older || unread);

const HOUR = 60 * 60_000;
const AT = '03:10';
const DAY = 24 * HOUR;

/** The last ten past three before this moment, and the next one. */
function nightsAround(now: string, zone: string) {
  const at = Date.parse(now);
  const [before, today, after] = [-DAY, 0, DAY].map((ms) => beginningOf(dayIn(new Date(at + ms).toISOString(), zone), zone, AT)) as [number, number, number];
  return today <= at ? { last: today, next: after } : { last: before, next: today };
}
/** How long until the next copy, or nothing when one is due. One that failed is tried again after an hour, and one that lacks something with the next night. */
export function untilNight(tried: Tried | undefined, now: string, zone: string) {
  const { last, next } = nightsAround(now, zone);
  // An hour at most, for a computer that slept counts no time.
  const wait = Math.min(HOUR, next - Date.parse(now));
  if (!tried || tried.how === 'begun') return undefined;
  const at = Date.parse(tried.at);
  // The clock may have been set back.
  if (at > Date.parse(now) || at < last) return undefined;
  if (tried.how === 'good' || tried.how === 'lacks') return wait;
  const again = at + HOUR - Date.parse(now);
  return again > 0 ? Math.min(again, wait) : undefined;
}

const keyOf = ({ area, computer, month }: Count) => JSON.stringify([area, computer, month]);
/** All that some files hold, put together. What was taken out for a reason counts as if it were there. */
export function totalOf(files: Pick<Kept, 'counts' | 'gone'>[]) {
  const all = new Map<string, Count>();
  for (const one of files.flatMap(({ counts = [], gone = [] }) => [...counts, ...gone])) {
    const before = all.get(keyOf(one));
    all.set(keyOf(one), before ? { ...before, things: before.things + one.things } : one);
  }
  return [...all.values()];
}
/** What the one before held and this one does not. */
export function lacking(before: Count[], now: Count[]) {
  const there = new Map(now.map((one) => [keyOf(one), one.things]));
  return before.flatMap((one) => {
    const things = one.things - (there.get(keyOf(one)) ?? 0);
    return things > 0 ? [{ ...one, things }] : [];
  });
}

/** An attachment goes by its checksum, also when only a smaller form of it stands. */
const placeIn = ({ path }: Pick<Kept, 'path'>) => path.replace(/\.[0-9a-f]{64}\.webp$/, '');
const ATTACHED = /^(areas\/[^/]+\/)(apart\/)?(files\/)/;
/**
 * The files of a night as they are held against another one. An attachment moves between its area and what is kept apart in
 * it, and is the same there. One that stands in both, for it moved while the night was made, counts once.
 */
export function settledOf(files: Pick<Kept, 'path' | 'counts' | 'gone'>[]) {
  const all = new Map<string, Pick<Kept, 'path' | 'counts' | 'gone'>>();
  for (const one of files) {
    if (!ATTACHED.test(one.path)) all.set(one.path, one);
    else {
      const path = placeIn(one).replace(ATTACHED, '$1$3');
      all.set(path, { path, counts: one.counts?.map((its) => ({ ...its, area: its.area.replace(/\/apart$/, '') })) });
    }
  }
  return [...all.values()];
}

/** What some file of the one before held and the same file does not hold now. Newer things in other files make up for none of it. */
export function missingFrom(before: Pick<Kept, 'path' | 'counts' | 'gone'>[], now: Pick<Kept, 'path' | 'counts' | 'gone'>[]) {
  const there = new Map(now.map((one) => [placeIn(one), one]));
  return totalOf(before.map((one) => {
    const its = there.get(placeIn(one));
    return { counts: lacking(totalOf([one]), its ? totalOf([its]) : []) };
  }));
}
