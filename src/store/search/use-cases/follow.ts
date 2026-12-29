import type { DiskRoom } from '../../../both/room/offers.ts';
import { textFrom } from '../../../both/conversations/offers.ts';
import { besideOf, lyingIn, searchedIn, type Files, type Numbered, type Records, type Register } from '../../records/offers.ts';
import { besideIn, entryOf, SEARCHED, type Entry } from '../domain/entry.ts';
import type { Attempt, IndexWriting, Known, Passed } from '../ports/index-writing.ts';

/** In one step, so that it stays well under a second. */
const PIECES = 512;
const BYTES = 4 * 1024 * 1024;
/** Of files. All of it is words, and those take the longest. */
const FILE_BYTES = 512 * 1024;
/** So many are read again in one step. */
const ANEW = 512;
const TIMES = 3;
/** A step that may take longer than this is told of before it is begun. */
const SHORT = 30_000;
const FEWER = 8;

/** Since the start: how far each file went then, which files are passed over, which are no longer there, whether the disk is full, and between which numbers what could not be read then is still to be tried. */
type State = { held: Record<string, number>; passed: Map<string, Passed>; gone: string[]; full: boolean; anew: Map<string, { after: number; upTo: number }> };

const isOlders = (file: string) => file.includes('/');
/** What came from its own source first, of that the latest week, and in it the last part. */
const latestFirst = (a: string, b: string) => {
  const [isA, isB] = [a, b].map(isOlders) as [boolean, boolean];
  if (isA !== isB) return Number(isA) - Number(isB);
  const [[a1 = '', a2], [b1 = '', b2]] = [a.split('.'), b.split('.')];
  return b1.localeCompare(a1) || Number(b2) - Number(a2);
};

/** After a stop in the middle fewer pieces are taken, down to one, so that the one over which the writer ends is found. */
function next(before: Attempt | undefined, after: number): Attempt {
  if (!before?.times || before.after !== after) return { after, most: before?.most ?? PIECES, times: 1 };
  return before.most === 1 ? { ...before, times: before.times + 1 } : { after, most: Math.ceil(before.most / FEWER), times: 1 };
}

/**
 * Brings what the records hold into the index of each area, a step at a time. It goes by the numbers of each file, so
 * whatever comes back is read, and nothing waits behind a file or a piece that cannot be read. A step says whether more
 * is left to do, or that the disk is full. What was passed over is tried again when the program starts, and so is a piece in
 * which something could not be read, because this release may know its form. `floor`: so many bytes stay free in the `room`
 * when an index of a new form is begun beside the one before. Until it fits, that one answers. `mayTryAnew`: whether what could not
 * be read is tried again now. Each of these takes as long as many new things, so it waits while an older archive comes in.
 */
export function follower({ records: all, files, register, index, room, floor, mayTryAnew }: { records: Records; files: Pick<Files, 'read'>; register: Register; index: IndexWriting; room: DiskRoom; floor: number; mayTryAnew(): boolean }) {
  const areas = new Map<string, State>();
  /** The files of an area and those that an older archive handed over for it, each by the name that the search has for it. */
  const inBoth = async (area: string, filesOf: (folder: string) => Promise<Record<string, number>>) => {
    const there = await all.areas();
    const some = await Promise.all([area, besideOf(area)].filter((folder) => there.includes(folder)).map(async (folder) => Object.entries(await filesOf(folder)).map(([file, number]) => [searchedIn(folder, file).file, number] as const)));
    return Object.fromEntries(some.flat());
  };
  const records = {
    files: (area: string) => inBoth(area, all.files),
    after: (area: string, name: string, ...more: [number, number, number?]) => { const { area: folder, file } = lyingIn(area, name); return all.after(folder, file, ...more); },
    numberAfter: (area: string, name: string, number: number) => { const { area: folder, file } = lyingIn(area, name); return all.numberAfter(folder, file, number); },
  };

  /** The records are the truth: what a file no longer holds goes from the index too. */
  const compared = async (area: string): Promise<State> => {
    const files = await records.files(area);
    const state: State = { held: Object.fromEntries(Object.entries(files).filter(([, highest]) => highest < Infinity)), passed: new Map(), gone: [], full: false, anew: new Map() };
    for (const [file, { last, highest, damaged }] of Object.entries(await index.files(area))) {
      const now = state.held[file];
      // A file that was lost may have been begun again under its name, and holds higher numbers by now.
      const next = now === undefined ? await records.after(area, file, highest, 1) : highest ? await records.numberAfter(area, file, highest - 1) ?? highest : 0;
      if (next === 'gone' || now !== undefined && (now < highest || next !== highest)) state.gone.push(file);
      else if (typeof next === 'string') {
        state.passed.set(file, next);
        state.held[file] = last;
      } else {
        state.anew.set(file, { after: 0, upTo: highest });
        if (damaged !== undefined) await index.rewind(area, file, damaged - 1);
      }
    }
    return state;
  };

  /** An entry for each piece, with the words of the file that it names, and no more of them once those files have so many bytes. */
  const entriesFrom = async (area: string, name: string, pieces: Numbered[]) => {
    const entries: Entry[] = [];
    let room = FILE_BYTES;
    for (const piece of pieces) {
      const its = besideIn(piece);
      if (its && room <= 0) break;
      const bytes = its && await files.read(lyingIn(area, name).area, its.sum, 0, SEARCHED);
      room -= bytes?.length ?? 0;
      entries.push(entryOf(piece, bytes && textFrom(bytes, bytes.length === its!.size)));
    }
    return entries;
  };

  const read = async (area: string, file: string, last: number, known: Known | undefined, state: State) => {
    const after = known?.upTo ?? 0;
    const before = await index.attempt(area, file);
    // What had no room is no fault of the pieces.
    const attempt = state.full && before ? before : next(before, after);
    if (attempt !== before && await index.begin(area, file, attempt) === 'full') return 'full';
    const most = Math.min(PIECES, attempt.most * FEWER);
    if (attempt.times > TIMES) {
      const number = await records.numberAfter(area, file, after);
      return index.add(area, file, number ?? last, [], number === undefined ? [] : [{ number, why: 'failed' }], most);
    }
    const found = await records.after(area, file, after, attempt.most, BYTES);
    if (typeof found === 'string') return void state.passed.set(file, found);
    const entries = await entriesFrom(area, file, found.pieces);
    // Where the files had no more room, the next step goes on from there.
    const end = entries.length < found.pieces.length ? entries.at(-1)!.number : Infinity;
    const unread = found.unread.filter((number) => number <= end);
    const numbers = [...entries.map(({ number }) => number), ...unread];
    // The register may know of more than a file holds that lost something meanwhile. The next start finds that out.
    return index.add(area, file, numbers.length ? Math.max(...numbers) : last, entries, unread.map((number) => ({ number, why: 'damaged' as const })), most);
  };

  /** The index leaves out what it has as it is, so the others cost nothing but the look. */
  const tryAnew = async (area: string, state: State) => {
    for (const [file, its] of state.anew) {
      const before = await index.attempt(area, file);
      const [first = Infinity, ...others] = await index.unread(area, file, its.after, ANEW);
      if (first > its.upTo || state.passed.has(file)) {
        state.anew.delete(file);
        continue;
      }
      const attempt = state.full && before?.after === first - 1 ? before : next(before, first - 1);
      const numbers = [first, ...others].slice(0, attempt.most).filter((number) => number <= its.upTo);
      const isTooMuch = attempt.times > TIMES;
      if (attempt !== before && !isTooMuch && await index.begin(area, file, attempt) === 'full') return 'full';
      let last = first;
      const entries: Entry[] = [];
      if (!isTooMuch) {
        // In one stretch, so that pieces which are packed together are unpacked once.
        const found = await records.after(area, file, first - 1, numbers.at(-1)! - first + 1, BYTES);
        const { pieces, unread } = typeof found === 'string' ? { pieces: [], unread: [] } : found;
        // Where the room ran out before the last of them, the next step goes on from there.
        const reached = Math.max(0, ...pieces.map(({ number }) => number), ...unread) || numbers.at(-1)!;
        const wanted = new Set(numbers.filter((number) => number <= reached));
        const its = pieces.filter(({ number }) => wanted.has(number));
        entries.push(...await entriesFrom(area, file, its));
        last = entries.length < its.length ? entries.at(-1)!.number : Math.max(first, ...wanted);
      }
      state.full = await index.add(area, file, last, entries, isTooMuch ? [{ number: first, why: 'failed' }] : [], Math.min(PIECES, attempt.most * FEWER)) === 'full';
      if (state.full) return 'full';
      its.after = last;
      return 'more';
    }
  };

  /** Brings an area one step on. What waits until no area lacks anything of its own sources is given back as `goesOn`, and `isOlder` when it reads what an older archive handed over. */
  const step = async (area: string, within: number): Promise<'more' | 'full' | { isOlder: boolean; goesOn(): Promise<'more' | 'full' | 'done' | { takes: number }> }> => {
    const needs = areas.has(area) ? 0 : await index.needs(area);
    if (needs && await room.free() < needs + floor) return 'full';
    const state = areas.get(area) ?? await compared(area);
    areas.set(area, state);
    const [gone] = state.gone;
    if (gone !== undefined) {
      const numbers = await index.numbersIn(area, gone, PIECES);
      if (await (numbers.length ? index.remove(area, numbers, 'dropped') : index.drop(area, gone)) === 'full') return 'full';
      if (!numbers.length) state.gone.shift();
      return 'more';
    }
    // The register does not know of a file that was damaged when it was made and is mended now.
    const last = { ...state.held, ...await inBoth(area, register.files) };
    const known = await index.files(area);
    const news = Object.entries(last).filter(([file, number]) => known[file]?.last !== number || known[file]?.passed !== state.passed.get(file));
    if (news.length && await index.note(area, Object.fromEntries(news.map(([file, number]) => [file, { last: number, passed: state.passed.get(file) }]))) === 'full') return 'full';
    const file = Object.keys(last).filter((one) => !state.passed.has(one) && (known[one]?.upTo ?? 0) < last[one]!).toSorted(latestFirst)[0];
    if (file === undefined) {
      // Last, so that nothing new waits for the room that writing the file anew needs.
      const writtenAnew = async () => {
        const takes = await index.owes(area);
        // A long one waits, as what could not be read does, while an older archive comes in.
        if (takes > within) return mayTryAnew() ? { takes } : 'done';
        return await index.anew(area) ?? 'done';
      };
      return { isOlder: false, goesOn: async () => await index.finish(area) ?? (mayTryAnew() ? await tryAnew(area, state) : undefined) ?? await writtenAnew() };
    }
    const goesOn = async () => {
      state.full = await read(area, file, last[file]!, known[file], state) === 'full';
      return state.full ? 'full' : 'more';
    };
    return isOlders(file) ? { isOlder: true, goesOn } : goesOn();
  };

  /** `within`: so many ms this step may take. One that would take longer is not done, and its time is given back. */
  return async (within = SHORT) => {
    let full = false;
    const waits = [];
    for (const area of new Set((await all.areas()).map((folder) => searchedIn(folder, '').area))) {
      const said = await step(area, within);
      if (said === 'more') return said;
      if (said !== 'full') waits.push(said);
      // An area that waits for room holds up no other.
      full ||= said === 'full';
    }
    for (const { goesOn } of waits.toSorted((a, b) => Number(a.isOlder) - Number(b.isOlder))) {
      const said = await goesOn();
      if (said === 'more' || typeof said === 'object') return said;
      full ||= said === 'full';
    }
    return full ? 'full' : 'done';
  };
}
