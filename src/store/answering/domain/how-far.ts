import type { Gap, Note, Reach, Reason } from '../../../both/answers/offers.ts';
import type { State } from '../../search/offers.ts';

/**
 * What the store heard of a computer that brings for the area. `at`: when it spoke last, since the store runs, and `upTo`
 * when it had looked through everything and brought what it found. `waits`: things of the area that the store cannot take.
 * `t3`: that cannot be read there. `refused`: nothing is taken from it now. `isUnfinished`: it has not said, since the store runs, that it came to an end. `isStranger`: it has no key and never had one. `inDoubt`: something waits there of which nobody knows whose it is.
 */
export type Bringer = { computer: string; at?: string; upTo?: string; waits?: number; t3?: { since?: string; changed?: true }; refused?: true; isUnfinished?: true; isStranger?: true; inDoubt?: true };
/** `since`: the store runs from then on. */
export type Standing = { since: string; bringers: Bringer[] };
/** `came`: when the last thing of each computer came, by its name. `behind`: the first thing that is not in the index, and when the last one before it came. `open`: the files of the records that the index has not read to their end, and `unread` those that cannot be read, which it may not know. `count`: all things that came. */
export type Facts = { now: string; standing: Standing; came: Record<string, string>; state: State; open: string[]; unread: string[]; behind?: { came: string; before?: string }; count: number };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const time = (at: string) => Date.parse(at);
const [earliest, latest] = [(all: string[]) => all.toSorted()[0], (all: string[]) => all.toSorted().at(-1)];

/** Of each computer: when it is known to have brought everything, and what has to be said of it. */
function bringing({ now, standing, came }: Facts) {
  const gaps: Gap[] = [];
  const notes: Note[] = [];
  const waiting: Note[] = [];
  const [inTouch, others]: string[][] = [[], []];
  for (const { computer, at, upTo, waits, t3, refused, isUnfinished, isStranger, inDoubt } of standing.bringers) {
    // A card names it, and it never joined.
    if (isStranger && at === undefined && came[computer] === undefined) continue;
    const last = at ?? came[computer] ?? standing.since;
    const isAway = time(now) - time(at ?? standing.since) > HOUR;
    if (refused || isAway && time(now) - time(last) > 3 * DAY) gaps.push({ reason: 'not-brought', computer, since: last });
    else if (isAway) notes.push({ note: 'away', computer, since: last });
    if (t3 || isUnfinished) gaps.push({ reason: 't3-unread', computer, ...t3 });
    if (waits) waiting.push({ note: 'left-out', computer, wait: waits });
    if (inDoubt) waiting.push({ note: 'left-out', computer, inDoubt });
    if (!isUnfinished) (refused || isAway ? others : inTouch).push(upTo ?? last);
  }
  return { gaps, notes, waiting, upTo: earliest(inTouch) ?? latest(others) ?? now };
}

/** Worked out from what the store and the register know, and never from what was found, nor from what the index says of itself. */
export function howFar(area: string, facts: Facts): Reach | Reason {
  const { now, state, open, unread, behind, count } = facts;
  const { gaps, notes, waiting, upTo } = bringing(facts);
  const limits = [upTo, now];
  const newest = open.toSorted().at(-1);
  if (newest !== undefined && !state.isWhole) {
    // The newest is read first, so once something was read nothing is missing of what came after this week.
    const from = new Date(time(newest.slice(0, 10)) + 7 * DAY).toISOString();
    if (from > now || !Object.values(state.files).some(Boolean)) return { reason: 'no-index', done: Math.min(99, Math.floor(100 * state.things / count)) };
    gaps.push({ reason: 'index-again', from: from.slice(0, 10) });
  } else if (behind) {
    const { before, came } = behind;
    // Two may come at one moment, and once a clock was set back the later one came earlier.
    limits.push(before !== undefined && before < came ? before : new Date(time(came) - 1).toISOString());
    if (time(now) - time(behind.came) > HOUR) gaps.push({ reason: 'not-searched-yet', since: behind.came });
  }
  for (const week of new Set([...state.passed, ...unread].map((name) => name.slice(0, 10)).toSorted())) gaps.push({ reason: 'damaged', week });
  if (state.leftOut) waiting.unshift({ note: 'left-out', things: state.leftOut });
  return { looked: gaps.length ? 'part' : 'through', area, upTo: earliest(limits)!, gaps, notes: [...notes, ...waiting] };
}

/** What the store keeps of a computer's beats. `areas`: of each area how far it is there, by the store's clock. */
export type Heard = { at?: string; refused?: true; t3?: Bringer['t3']; areas: Record<string, { upTo?: string; waits: number; inDoubt?: true }> };
/** What a beat says, and by how many milliseconds the clock there is ahead. `isOff`: too many, so nothing is taken from there. */
export type Beat = { ahead: number; isOff: boolean; areas: { area: string; upTo?: string; waits: number; inDoubt?: true }[]; t3?: Bringer['t3'] };

/** The beat before counts where this one does not know: while something is on its way there, it only says that. */
export function heardFrom(before: Heard | undefined, now: string, { ahead, isOff, areas, t3 }: Beat): Heard {
  if (isOff) return { areas: {}, ...before, refused: true };
  const ours = (at: string) => new Date(Math.min(time(at) - ahead, time(now))).toISOString();
  const told = areas.map(({ area, upTo, waits, inDoubt }) => {
    const known = upTo === undefined ? before?.areas[area]?.upTo : ours(upTo);
    return [area, { ...known === undefined ? {} : { upTo: known }, waits, ...inDoubt ? { inDoubt } : {} }] as const;
  });
  return { at: now, areas: { ...before?.areas, ...Object.fromEntries(told) }, ...t3 ? { t3: { ...t3, ...t3.since === undefined ? {} : { since: ours(t3.since) } } } : {} };
}
export function bringerFrom(computer: string, area: string, heard: Heard | undefined, mayBring: boolean, isStranger: boolean): Bringer {
  const { at, refused, t3, areas = {} } = heard ?? {};
  const { upTo, waits, inDoubt } = areas[area] ?? {};
  return {
    computer, ...at === undefined ? {} : { at }, ...upTo === undefined ? {} : { upTo }, ...waits ? { waits } : {}, ...inDoubt ? { inDoubt } : {}, ...isStranger ? { isStranger } : {}, ...t3 ? { t3 } : {},
    ...refused || !mayBring ? { refused: true } : {}, ...!refused && mayBring && upTo === undefined ? { isUnfinished: true } : {},
  };
}
