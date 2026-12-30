import type { Health } from '../../../both/answers/offers.ts';
import type { Left } from '../../../both/line/offers.ts';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** While the archive is away, the person is waited for only once the room for what waits here ends within so long. */
const LONG = 3 * DAY;
/** Beyond this nobody plans the room of a disk. */
const YEARS = 3650 * DAY;

/** What the taker cannot mend itself, by what it wrote down. Only the person hears of folders. */
export function troublesIn({ heard, since, waits, free, floor, trouble }: Left, now: string, isPerson: boolean): Health[] {
  const { t3, cuts, deletes, lostFrom, stays = [], claimed = [], unsure, gone, ofNoArea, moved = [], notLet = 0, twoTakeRest, olderWaits, tooLong, unread, desk } = trouble;
  const [away, room] = [Date.parse(now) - Date.parse(since), free - floor];
  const left = away * room / waits;
  const isAway = heard === 'away' && away >= HOUR && waits > 0 && (lostFrom !== undefined || left <= LONG);
  // What belongs to an area that does not come here waits for nobody, and neither does what the person left here.
  const doubt = stays.filter(({ why }) => why !== 'elsewhere' && why !== 'for-good');
  // Nobody can settle these yet.
  const isIdle = doubt.every(({ why }) => why === 'moved');
  const foldersOf = (all: { folder: string }[]) => all.map(({ folder }) => folder);
  return [
    ...t3 ? [{ is: 'broken', why: 'unread', how: t3.why, ...t3.since === undefined ? {} : { since: t3.since } } as const] : [],
    ...cuts ? [{ is: 'broken', why: 'cuts' } as const] : [],
    ...deletes ? [{ is: 'broken', why: 'deletes' } as const] : [],
    ...isAway ? [{ is: 'person', why: 'away', since, bytes: waits, room: Math.max(0, room), ...room > 0 && left < YEARS ? { until: new Date(Date.parse(now) + left).toISOString() } : {} } as const] : [],
    ...lostFrom !== undefined && !isAway ? [{ is: 'person', why: 'lost', from: lostFrom } as const] : [],
    ...notLet ? [{ is: 'person', why: 'not let', conversations: notLet } as const] : [],
    ...twoTakeRest ? [{ is: 'person', why: 'two take the rest' } as const] : [],
    ...olderWaits ? [{ is: 'person', why: 'older waits', ...olderWaits } as const] : [],
    ...doubt.length ? [{ is: isIdle ? 'works' : 'person', why: 'doubt', stays: doubt, ...isPerson ? { folders: { claimed: foldersOf(claimed), unsure: foldersOf(unsure), ...gone ? { gone } : {}, ofNoArea: foldersOf(ofNoArea), moved } } : {} } as const] : [],
    ...desk ? [{ is: 'works', why: 'desk', ...desk } as const] : [],
    ...tooLong || unread ? [{ is: 'works', why: 'kept', tooLong, unread } as const] : [],
  ];
}

/** It works: when the store took something last, and since when it has been away and how much waits for it, once that is an hour. */
export function worksBy({ heard, since, brought, waits }: Left, now: string): Health {
  const isAway = heard === 'away' && Date.parse(now) - Date.parse(since) >= HOUR;
  return { is: 'works', why: 'works', ...brought === undefined ? {} : { last: brought }, ...isAway ? { away: since, ...waits > 0 ? { waits } : {} } : {} };
}

const SURE = ['no-key', 'key-taken-back', 'too-old', 'store-too-old', 'stranger', 'clock-off'] as const;
/** Why the store takes nothing in: what it said in place of that, or since when it has taken `nothing`. Nothing when that may pass by itself. */
export function refusedFor({ heard, since, stuck }: Left, now: string): typeof SURE[number] | { nothing: string } | undefined {
  const sure = SURE.find((one) => one === heard);
  if (sure || heard === 'away') return sure;
  const from = heard === 'heard' || stuck !== undefined && stuck < since ? stuck : since;
  return from !== undefined && Date.parse(now) - Date.parse(from) >= HOUR ? { nothing: from } : undefined;
}
