import type { Gap, Note, Reach, Reason } from '../../../both/answers/offers.ts';
import type { Reported } from '../../../both/line/offers.ts';
import { isBeside, lyingIn } from '../../records/offers.ts';
import type { State } from '../../search/offers.ts';
import type { Meaning } from './by-meaning.ts';

/**
 * What the store heard of a computer that brings for the area. `at`: when it spoke last, also before the store started, and `upTo`
 * when it had looked through everything and brought what it found. `waits`: things of the area that the store cannot take.
 * `t3`: that cannot be read there. `refused`: nothing is taken from it now. `isUnfinished`: it has never said that it came to an end. `isStranger`: it has no key and never had one. `inDoubt`: something waits there of which nobody knows whose it is.
 * `older`: what these older archives there have for the area is still coming over.
 */
export type Bringer = { computer: string; at?: string; upTo?: string; waits?: number; t3?: Reported['t3']; refused?: true; isUnfinished?: true; isStranger?: true; inDoubt?: true; older?: string[] };
/** `since`: the store runs from then on. `noRoom`: the index has none on its disk. `meaning`: how the search by meaning is, unless nobody asked for it. */
export type Standing = { since: string; bringers: Bringer[]; collections?: { id: string; name: string }[]; noRoom?: true; meaning?: Meaning };
/** `came`: when the last thing of each computer came, by its name. `behind`: the first thing that is not in the index, and when the last one before it came. `open`: the files of the records that the index has not read to their end, and `unread` those that cannot be read, which it may not know. `older`: the same as `behind`, of what older archives handed over, or `unknown` where the register cannot tell. `highest`: the highest number among the files of the records. Things have one row of numbers, so no fewer have come, and counting them would read every one. */
export type Facts = { now: string; standing: Standing; came: Record<string, string>; state: State; open: string[]; unread: string[]; behind?: Behind; older?: Behind | 'unknown'; highest: number };
type Behind = { came: string; before?: string };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** A beat comes each minute, so one that had brought everything may seem to lag by so much. */
const LAG = 5 * 60_000;
const time = (at: string) => Date.parse(at);
const [earliest, latest] = [(all: string[]) => all.toSorted()[0], (all: string[]) => all.toSorted().at(-1)];

/** Never heard of, gone before it had brought everything, behind when it went, or away with all of it here. */
function awayNote(computer: string, at: string | undefined, last: string, whole: string | undefined): Note {
  if (at === undefined) return { note: 'away', computer };
  if (whole === undefined) return { note: 'away', computer, since: last, isPart: true };
  return { note: 'away', computer, since: last, ...time(last) - time(whole) > LAG ? { upTo: whole } : {} };
}

/** Of each computer: when it is known to have brought everything, and what has to be said of it. */
function bringing({ now, standing, came }: Facts) {
  const gaps: Gap[] = [];
  const notes: Note[] = [];
  const waiting: Note[] = [];
  const [inTouch, others, words]: string[][] = [[], [], []];
  for (const { computer, at, upTo, waits, t3, refused, isUnfinished, isStranger, inDoubt, older = [] } of standing.bringers) {
    // A card names it, and it never joined.
    if (isStranger && at === undefined && came[computer] === undefined) continue;
    const last = at ?? came[computer] ?? standing.since;
    // One that is not there is only away, however long, and whatever it said last of its own trouble.
    const isAway = !refused && time(now) - time(at ?? standing.since) > HOUR;
    const whole = upTo === undefined || t3 && t3.since === undefined ? undefined : earliest([upTo, ...t3?.since === undefined ? [] : [t3.since]]);
    if (refused) gaps.push({ reason: 'not-brought', computer, since: last });
    if (isAway) notes.push(awayNote(computer, at, last, whole));
    else if (isUnfinished && !t3 && at !== undefined) gaps.push({ reason: 'filling', computer });
    else if (t3 || isUnfinished) gaps.push({ reason: 't3-unread', computer, ...t3 });
    for (const name of older) gaps.push({ reason: 'older-coming', name });
    if (waits) waiting.push({ note: 'left-out', computer, wait: waits });
    if (inDoubt) waiting.push({ note: 'left-out', computer, inDoubt });
    const known = isAway ? whole : isUnfinished ? undefined : upTo ?? last;
    if (known === undefined) words.push(last);
    else (refused || isAway ? others : inTouch).push(known);
  }
  // With nobody known to have had everything, nothing was looked through, and what is said of those that are away is missing.
  const isBlind = !inTouch.length && !others.length;
  const missed: Gap[] = isBlind ? notes.splice(0).flatMap((one) => one.note === 'away' ? [{ reason: 'away', computer: one.computer, ...one.since === undefined ? {} : { since: one.since }, ...one.isPart ? { isPart: true as const } : {} }] : []) : [];
  return { gaps: [...gaps, ...missed], notes, waiting, upTo: earliest(inTouch) ?? latest(others) ?? latest(words) ?? now };
}

/** Two may come at one moment, and once a clock was set back the later one came earlier. */
const lastBefore = ({ came, before }: Behind) => before !== undefined && before < came ? before : new Date(time(came) - 1).toISOString();

/** Worked out from what the store and the register know, and never from what was found, nor from what the index says of itself. */
export function howFar(area: string, facts: Facts): Reach | Reason {
  const { now, state, unread, behind, older, highest } = facts;
  const { gaps, notes, waiting, upTo } = bringing(facts);
  const limits = [upTo, now];
  const newest = facts.open.filter((name) => !isBeside(name)).toSorted().at(-1);
  if (newest !== undefined && !state.isWhole) {
    // The newest is read first, so once something was read nothing is missing of what came after this week.
    const from = new Date(time(newest.slice(0, 10)) + 7 * DAY).toISOString();
    if (from > now || !Object.entries(state.files).some(([name, upTo]) => upTo && !isBeside(name))) return { reason: 'no-index', done: Math.min(99, Math.floor(100 * state.things / highest)) };
    gaps.push({ reason: 'index-again', from: from.slice(0, 10) });
  } else if (behind) {
    limits.push(lastBefore(behind));
    if (facts.standing.noRoom) gaps.push({ reason: 'not-searched-yet', since: behind.came, noRoom: true });
    else if (time(now) - time(behind.came) > HOUR) gaps.push({ reason: 'not-searched-yet', since: behind.came });
  }
  // Whoever is sent to the older archive finds there what is not searched here.
  if (older && !gaps.some(({ reason }) => reason === 'older-coming')) {
    if (older !== 'unknown' && state.isWhole && time(now) - time(older.came) <= HOUR) limits.push(lastBefore(older));
    else gaps.push({ reason: 'older-coming' });
  }
  for (const week of new Set([...state.passed, ...unread].map((name) => lyingIn('', name).file.slice(0, 10)).toSorted())) gaps.push({ reason: 'damaged', week });
  const lacks = Object.entries(state.lacks).filter(([lack]) => lack);
  if (state.leftOut) waiting.unshift({ note: 'left-out', things: state.leftOut, ...lacks.length ? { lacks: Object.fromEntries(lacks) } : {} });
  return { looked: gaps.length ? 'part' : 'through', area, upTo: earliest(limits)!, gaps, notes: [...notes, ...waiting] };
}

/** What a beat says, and by how many milliseconds the clock there is ahead. `isOff`: too many, so nothing is taken from there. */
export type Beat = { ahead: number; isOff: boolean; areas: { area: string; upTo?: string; waits: number; inDoubt?: true; older?: string[] }[]; t3?: Bringer['t3']; stays?: Reported['stays']; collections?: Reported['collections'] };

/** The beat before counts where this one does not know: while something is on its way there, it only says that. */
export function heardFrom(before: Reported | undefined, now: string, { ahead, isOff, areas, t3, stays, collections }: Beat): Reported {
  if (isOff) return { areas: {}, ...before, refused: true };
  const ours = (at: string) => new Date(Math.min(time(at) - ahead, time(now))).toISOString();
  const told = areas.map(({ area, upTo, waits, inDoubt, older }) => {
    const known = upTo === undefined ? before?.areas[area]?.upTo : ours(upTo);
    return [area, { ...known === undefined ? {} : { upTo: known }, waits, ...inDoubt ? { inDoubt } : {}, ...older ? { older } : {} }] as const;
  });
  return { at: now, areas: { ...before?.areas, ...Object.fromEntries(told) }, ...t3 ? { t3: { ...t3, ...t3.since === undefined ? {} : { since: ours(t3.since) } } } : {}, ...stays ? { stays } : {}, ...collections?.length ? { collections } : {} };
}
export function bringerFrom(computer: string, area: string, heard: Reported | undefined, mayBring: boolean, isStranger: boolean): Bringer {
  const { at, refused, t3, areas = {} } = heard ?? {};
  const { upTo, waits, inDoubt, older } = areas[area] ?? {};
  return {
    computer, ...at === undefined ? {} : { at }, ...upTo === undefined ? {} : { upTo }, ...waits ? { waits } : {}, ...inDoubt ? { inDoubt } : {}, ...older ? { older } : {}, ...isStranger ? { isStranger } : {}, ...t3 ? { t3 } : {},
    ...refused || !mayBring ? { refused: true } : {}, ...!refused && mayBring && upTo === undefined ? { isUnfinished: true } : {},
  };
}
