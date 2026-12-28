import { filesOf, givenIn, restOf } from '../../../both/conversations/offers.ts';
import { LONGEST_MESSAGE, type FileOf, type Rest } from '../../../both/line/offers.ts';
import type { NotRead, SourceT3, Stamp, Thread } from '../../sources/offers.ts';
import { begunThread, isSpoiled, lostOf, markOf, settled, stayOf, type Copy, type Noted } from '../domain/copy.ts';
import type { Waiting } from '../ports/waiting.ts';
import { fetchFile, nameOfFile, type FetchPorts } from './fetch.ts';
import { keep, type Room, type Shelf } from './make-room.ts';

/** So many bytes of rows are read at once, and so many rows. */
const STEP = 128 * 1024;
const MOST = 100;
/** A row that nobody finishes in this time comes as it is. */
const HOUR = 60 * 60_000;
const END = Buffer.from('\n');
/** Raised by a release that reads more out of a row than the one before, so that each thread is looked at once more. Only its rows with another stamp come again. */
const READS = 2;
/** T3 may write once more in the moment that a time names. */
const MOMENT = 1000;

/** `not`: why something of T3 was not read. `threads`: all of them by their ids. `more`: the time was over before all were looked at. `behind`: there was no room. `lost`: so many lines stood in a damaged copy and stand nowhere else. `rest`: of the newest long result that was read. */
export type LookAtT3 = { rest?: Rest; not?: NotRead; threads?: Map<string, Thread>; more: boolean; behind: boolean; lost: number };
/** `before`: when all of T3 was looked through last. */
type Ports = FetchPorts & { now: string; before: string | undefined; isOver(): boolean };
type How = 'read' | 'behind' | 'over' | NotRead;

/** Enough of a sum to tell the few stays of one thread apart. */
const signOfStay = (conversation: string) => markOf(conversation).slice(0, 4);

/** Copies the rows that are new since the last look, or another one than then. Each goes to the copy of the project in which it was seen first, or in which the thread was when it was said, so a word stays where it was said. */
export async function lookAtT3({ t3, waiting, room, layOf, now, before, isOver }: Ports, shelf: Shelf, all: Thread[] | NotRead): Promise<LookAtT3> {
  if (typeof all === 'string') return { not: all, more: false, behind: false, lost: 0 };
  const threads = new Map(all.map((one) => [one.id, one]));
  /** The numbers of the copies of each thread, in the order in which they were begun. */
  const copiesOf = new Map<string, number[]>();
  for (const number of [...shelf.copies.keys()].toSorted((a, b) => a - b)) {
    const { source, place } = shelf.copies.get(number)!;
    if (source === 't3') copiesOf.set(place, [...copiesOf.get(place) ?? [], number]);
  }

  /** Whether an unfinished row is waited for: until it was the same for an hour, by the time that T3 gave it. One whose time is far ahead, for the clock was set back, is not. */
  const isAwaited = ({ writing }: Stamp) => writing !== undefined && Math.abs(Date.parse(now) - Date.parse(writing)) < HOUR;

  let rest: Rest | undefined;
  const take = async (thread: Thread): Promise<How> => {
    const mine = (copiesOf.get(thread.id) ?? []).map((number) => shelf.copies.get(number)!);
    const isAnew = mine.some(isSpoiled);
    const present = stayOf(thread);
    const { project, changes = 0 } = shelf.conversations.get(thread.id) ?? {};
    const seenIn = project === undefined ? undefined : stayOf({ id: thread.id, project });
    const live = new Map(mine.filter(({ damaged, lacks }) => !damaged && lacks === undefined).map(({ conversation, number }) => [conversation, number]));
    const liveOf = (conversation: string) => shelf.copies.get(live.get(conversation) ?? 0);
    const stamp = `${thread.time} ${thread.project} ${READS}`;
    const young = `${stamp} once more`;
    const known = liveOf(present)?.stamp;
    if ((seenIn ?? present) === present && known === stamp && !isAnew) return 'read';
    if (!await room.fits()) return 'behind';
    const told = await t3.changes(thread.id, thread.project);
    if (typeof told === 'string') return told;
    // Until one look went through all of it, T3 says where it began, and where T3 names no change, its first copy.
    const first = seenIn === undefined ? told.first : undefined;
    const from = seenIn ?? (first ? stayOf({ id: thread.id, project: first.project }) : mine[0]?.conversation ?? present);
    const unseen = told.at.slice(changes);
    const [earliest, latest] = [unseen[0]?.earliest, unseen.at(-1)?.latest];
    const isElsewhere = from !== present || unseen.length > 0;
    const amid = `${from} ${thread.project}`;
    const placeOf = ({ id, said }: Stamp) => {
      if (!isElsewhere || /^(threads|provider_threads)\//.test(id)) return present;
      if (said !== undefined && earliest !== undefined && said < earliest) return from;
      return said !== undefined && latest !== undefined && said > latest ? present : amid;
    };
    if (isAnew && await waiting.forget(thread.id) === 'full') return 'behind';

    const copyOf = (conversation: string): Copy => {
      const like = mine.findLast((one) => one.conversation === conversation);
      const isPresent = conversation === present || conversation === amid;
      const its = conversation === present ? thread : conversation === from ? first : undefined;
      const { folder = its?.folder || undefined, project = its?.title || undefined, between } = like ?? {};
      const title = isPresent && thread.title ? thread.title : project;
      const among = unseen.length > 1 ? told.folders : between?.among;
      const went = conversation === amid && isElsewhere ? { from, to: present, since: between?.since ?? earliest ?? before ?? now, until: latest ?? now, ...among ? { among } : {} } : between;
      return { ...liveOf(conversation) ?? begunThread(thread, conversation), ...folder === undefined ? {} : { folder }, ...title === undefined ? {} : { project: title }, ...told.at.length ? { moved: true } : {}, ...went ? { between: went } : {} };
    };
    const put = async (copy: Copy, bytes?: Uint8Array, rows?: Map<string, Noted>) => {
      const kept = await keep(waiting, shelf, copy, bytes, rows);
      if (kept === 'full') {
        room.isShort();
        return false;
      }
      live.set(kept.conversation, kept.number);
      tellFolder(shelf, kept);
      return true;
    };

    // The first one is begun first, so the store hears of the areas in their order, and a taker that is killed here knows it.
    if (first && !await put(copyOf(from))) return 'behind';
    const stays = new Map([...mine.map(({ conversation }) => conversation), present, from, amid].map((one) => [signOfStay(one), one]));
    let awaits = false;
    let sessions: string[] | undefined;
    for (let after: string | undefined, isLast = false; !isLast;) {
      const page = await t3.stamps(thread.id, after);
      if (typeof page === 'string') return page;
      const noted = await waiting.noted(thread.id, page.rows.map(({ id }) => markOf(id)));
      const fresh = page.rows.filter(({ id, stamp: says }) => noted.get(markOf(id))?.says !== markOf(says));
      const conversationOf = (one: Stamp) => stays.get(noted.get(markOf(one.id))?.stay ?? '') ?? placeOf(one);
      for (const [conversation, rows] of Map.groupBy(fresh, conversationOf)) {
        const stay = signOfStay(conversation);
        const awaited = new Set(rows.filter(isAwaited));
        awaits ||= awaited.size > 0;
        const begun = [...awaited].filter(({ id }) => !noted.has(markOf(id)));
        // Where it was begun is known from now on, also when it is finished in another project.
        if (begun.length && !await put(copyOf(conversation), undefined, new Map(begun.map(({ id }) => [markOf(id), { stay, says: '' }])))) return 'behind';
        // Reading one that no delivery could take would end the taker, and the next one, for want of memory.
        const long = rows.filter((one) => !awaited.has(one) && one.size > LONGEST_MESSAGE);
        if (long.length) {
          const copy = copyOf(conversation);
          if (!await put({ ...copy, long: [...new Set([...copy.long ?? [], ...long.map(({ id }) => id)])] }, undefined, new Map(long.map(({ id, stamp }) => [markOf(id), { stay, says: markOf(stamp) }])))) return 'behind';
        }
        const ready = rows.filter((one) => !awaited.has(one) && !long.includes(one));
        for (let at = 0; at < ready.length;) {
          if (isOver()) return 'over';
          if (!await room.fits()) return 'behind';
          const some: Stamp[] = [];
          for (let size = 0; at < ready.length && some.length < MOST && (!some.length || size + ready[at]!.size <= STEP); at++) {
            some.push(ready[at]!);
            size += ready[at]!.size;
          }
          const got = await t3.rows(thread.id, thread.project, some.map(({ id }) => id));
          if (typeof got === 'string') return got;
          // Somebody may have gone on with one of them meanwhile.
          const whole = got.filter(({ id, writing }) => !writing || some.some((one) => one.id === id && one.writing));
          awaits ||= whole.length < got.length;
          if (!whole.length) continue;
          const files: Copy['files'] = [];
          let given: string[] | undefined;
          let from = 0;
          for (const { id, text } of whole) {
            const its: FileOf[] = [];
            // Of a thread that came before anybody noted this, what stands there now counts.
            if (id.startsWith('threads/') && told.at.length && (isElsewhere || !liveOf(present)?.given)) given = givenIn(text).map(markOf);
            for (const file of filesOf(text)) {
              if (isOver()) return 'over';
              if (file.is === 'result' && !sessions) {
                const its = await t3.conversations(thread.id);
                if (typeof its === 'string') return its;
                sessions = [...its];
              }
              const got = await fetchFile({ t3, waiting, room, layOf }, shelf, nameOfFile(thread.id, id, file), { ...file, ...file.is === 'result' ? { sessions } : {} });
              if (got === 'full') return 'behind';
              its.push(got);
            }
            if (its.length) files.push({ from, all: its });
            from += Buffer.byteLength(text) + END.length;
            const cut = restOf(text);
            if (cut && !(rest && rest.at > cut.at)) rest = cut;
          }
          const bytes = Buffer.concat(whole.flatMap(({ text }) => [Buffer.from(text), END]));
          const copy = copyOf(conversation);
          const still = copy.long?.filter((id) => !whole.some((one) => one.id === id));
          if (!await put({ ...copy, read: copy.read + bytes.length, lines: copy.lines + whole.length, ...files.length ? { files: [...copy.files ?? [], ...files.map(({ from, all }) => ({ from: copy.read + from, all }))] } : {}, ...still ? { long: still } : {}, ...given ? { given: [...new Set([...copy.given ?? [], ...given])] } : {} }, bytes, new Map(whole.map((one) => [markOf(one.id), { stay, says: markOf(one.stamp) }])))) return 'behind';
          shelf.fresh.clear();
        }
      }
      after = page.next;
      isLast = after === undefined;
    }

    if (isElsewhere) {
      const about = { project: thread.project, changes: Math.max(changes, told.at.length) };
      if (await waiting.knows(thread.id, about) === 'full') return 'behind';
      shelf.conversations.set(thread.id, about);
    }
    const isYoung = !(Date.parse(now) - Date.parse(thread.time) >= MOMENT) && known !== young;
    if (!await put({ ...copyOf(present), stamp: awaits ? '' : isYoung ? young : stamp })) return 'behind';
    for (const copy of mine) if (isSpoiled(copy)) await keep(waiting, shelf, settled(copy));
    return 'read';
  };

  shelf.fresh.clear();
  let how: How = 'read';
  let not: NotRead | undefined;
  for (const thread of all.toSorted((a, b) => a.time < b.time ? 1 : -1)) {
    if (thread.gone && copiesOf.get(thread.id)?.some((number) => shelf.copies.get(number)!.damaged || isSpoiled(shelf.copies.get(number)!))) continue;
    how = isOver() ? 'over' : await take(thread);
    // One thread that the disk does not give back keeps no other waiting.
    if (how === 'unreadable') not = how;
    else if (how !== 'read') break;
  }
  if (how === 'busy' || how === 'changed' || how === 'missing') not = how;
  const lost = [...shelf.copies.values()].filter((one) => one.source === 't3' && threads.get(one.place)?.gone !== false);
  return { ...not ? { not } : {}, ...rest ? { rest } : {}, threads, more: how === 'over', behind: how === 'behind', lost: lost.reduce((so, one) => so + lostOf(one), 0) };
}

/** Whose a thread is, its folder tells, and each copy of it names that one. */
export function tellFolder({ conversations }: Shelf, { conversation, folder }: Copy) {
  const about = conversations.get(conversation);
  if (folder !== undefined && about?.folder === undefined) conversations.set(conversation, { ...about, folder });
}
