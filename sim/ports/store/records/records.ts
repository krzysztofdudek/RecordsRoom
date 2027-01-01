import type { Right } from '../../../../src/both/areas/offers.ts';
import { fault } from '../../../../src/both/faults/offers.ts';
import { countsOf } from '../../../../src/store/records/domain/count.ts';
import { signFor, type Seal } from '../../../../src/store/records/domain/key.ts';
import { isOlder } from '../../../../src/store/records/domain/apart.ts';
import { numbersAfter } from '../../../../src/store/records/domain/numbers.ts';
import { lastParts } from '../../../../src/store/records/domain/parts.ts';
import type { Numbered, Read } from '../../../../src/store/records/domain/piece.ts';
import { FULL, isClosed, weekOf } from '../../../../src/store/records/domain/week.ts';
import type { Reported } from '../../../../src/both/line/offers.ts';
import type { Key } from '../../../../src/store/person/offers.ts';
import type { Night, Noted, Own } from '../../../../src/store/copies/domain/night.ts';
import type { Records } from '../../../../src/store/records/ports/records.ts';
import type { Chosen } from '../person/proof.ts';
import type { Week } from '../search/vectors.ts';
import type { Kept } from '../../../../src/store/records/ports/register.ts';

/** Damaged in its last line, which shows only when it is read, or as a whole, or not to be opened. `chokes`: whoever reads its last line ends over it. `about`: of its last line nothing says any more what it names. */
export type Part = { week: string; part: number; packed: boolean; pieces: Numbered[]; damaged?: 'a line' | 'about' | 'whole' | 'shut' | 'chokes' };
/** A night, with what of the disk it holds. */
export type Snapshot = { night: Night; disk: Pick<Disk, 'noted' | 'areas' | 'files' | 'smaller' | 'seal' | 'taken' | 'computers'> & Partial<Pick<Disk, 'vectors' | 'keys' | 'passphrase' | 'rights'>> & { life?: string } };
/** `away`: the folder for them is not there. `laid` beside the archive to take its place, which it does once it is `noted`, and `replaced` by it. */
export type Copies = Noted & { last?: Snapshot & { damaged?: true }; other?: Snapshot; laid?: { disk: Snapshot['disk']; noted?: Noted } | undefined; replaced?: Pick<Disk, 'areas' | 'files'> | undefined; away?: true | undefined };
/** What of the writer's disk outlives it, and what can go wrong with it. */
export type Disk = {
  /** How many of each computer and month were taken out of a file, by area and file. */
  taken?: Map<string, { number: number; computer: string; said?: string; came: string }[]>;
  copies?: Copies;
  noted: number;
  areas: Map<string, Part[]>;
  seal?: Seal;
  /** Of the folders of older archives, by their areas. */
  marks?: Record<string, string>;
  registers: Map<string, { sums: Map<string, number>; files: Record<string, number>; pieces?: Map<number, Omit<Kept, 'number' | 'calls'>>; /** The numbers by the sum of a call. */ calls?: Map<string, Set<number>>; computers?: Map<string, string>; isMaking?: boolean }>;
  places: { of: Map<string, { area: string; computer: string; number: number }[]>; upTo: Map<string, number> };
  keys: Key[];
  /** The numbers for the search by meaning, by area and week. */
  vectors?: Map<string, Map<string, Week>>;
  /** By area and checksum. */
  files: Map<string, { bytes: Uint8Array; whole: boolean }>;
  passphrase?: Chosen;
  /** The wrong passphrases of each computer. */
  wrong?: Map<string, number>;
  rights?: Right[];
  computers: Record<string, Reported>;
  /** The smaller forms that stand in the place of attachments, those that are being made, and what was begun: by area and checksum. */
  smaller?: Map<string, { sum: string; bytes: Uint8Array }>;
  halves?: Map<string, { sum: string; bytes: Uint8Array }>;
  tried?: Set<string>;
  /** What the file with the person's word about smaller pictures says. Nothing when there is none. */
  smallerWord?: string | undefined;
  /** What is wrong with what makes pictures smaller. */
  pictures?: { short?: true; broken?: true; silent?: true; slow?: true };
  /** Somebody reads the records just now, so no file of them is written anew. */
  isRead?: boolean;
  /** Damaged or gone, of what stands beside the areas. */
  broken?: Own[];
  /** A writer holds it. */
  held: boolean;
  /** So many writes of each kind still fail: the disk is full. `note` is that of a number, `part` that of a part of a file, `file` the making of a file, `anew` the room for a second index, `opened` the opening of an index by a reader, `seen` its look for one, `copy` that of a copy, `given` its note of what it hands out, and `vectors` that of the numbers for the search by meaning. */
  full: { note: number; part: number; file: number; records: number; register: number; places: number; index: number; anew: number; opened: number; seen: number; given: number; copy: number; vectors: number };
};
export const notFull = () => ({ note: 0, part: 0, file: 0, records: 0, register: 0, places: 0, index: 0, anew: 0, opened: 0, seen: 0, given: 0, copy: 0, vectors: 0 });
export const emptyDisk = (): Disk => ({ noted: 0, areas: new Map(), registers: new Map(), places: { of: new Map(), upTo: new Map() }, keys: [], files: new Map(), computers: {}, held: false, full: notFull() });

/** How often something was written that waits for the disk. */
export const writes = new WeakMap<Disk, number>();
export function writing(disk: Disk, what: keyof Disk['full']) {
  writes.set(disk, (writes.get(disk) ?? 0) + 1);
  if (!disk.full[what]) return;
  disk.full[what] -= 1;
  throw new Error('the disk is full');
}

/** The bytes of a part up to each piece that was its last one. Each write asks for them, and a part of a busy week holds thousands. */
const upTo = new WeakMap<Numbered, number>();
function size({ pieces }: Part) {
  const [before, last] = [pieces.at(-2), pieces.at(-1)];
  if (!last) return 0;
  const known = upTo.get(last) ?? (before && upTo.get(before) || pieces.slice(0, -1).reduce((so, one) => so + Buffer.byteLength(one.text), 0)) + Buffer.byteLength(last.text);
  upTo.set(last, known);
  return known;
}
const closedAt = (part: Part, now: string, full: number) => isClosed({ week: part.week, bytes: size(part), lastCame: part.pieces.at(-1)?.came }, now, full);
const highest = (part: Part) => part.pieces.at(-1)?.number ?? 0;
export const nameOf = ({ week, part }: Part) => `${week}.${part}`;

export function recordsOn(disk: Disk, full: number = FULL): Records & { close(): void } {
  if (disk.held) throw new Error('another writer holds the records');
  disk.held = true;
  const all = [...disk.areas.values()].flat();
  if (!disk.noted && all.length) throw fault('records without their state');
  /** Found damaged by this writer. */
  const found = new Set<Part>();
  const whole = (part: Part) => (!part.damaged || part.damaged === 'a line' || part.damaged === 'about' || part.damaged === 'chokes') && !found.has(part);
  const wholeOf = (area: string) => (disk.areas.get(area) ?? []).filter(whole);
  const partOf = (area: string, name: string) => (disk.areas.get(area) ?? []).find((part) => nameOf(part) === name);
  const last = lastParts();
  for (const [area, parts] of disk.areas) for (const part of parts) last.saw(area, nameOf(part), whole(part) ? highest(part) : 0);
  let latest = Math.max(disk.noted, ...all.filter(whole).map(highest));
  const next = numbersAfter(latest, (upTo) => {
    writing(disk, 'note');
    disk.noted = upTo;
  });
  const marks = { ...disk.marks };
  let isHeld = false;
  /** The pieces that wait for one part. */
  let waiting: { part: Part; pieces: Numbered[] } | undefined;
  const settleWaiting = () => {
    if (waiting) {
      writing(disk, 'records');
      waiting.part.pieces.push(...waiting.pieces);
    }
    waiting = undefined;
  };
  /** As the writer sees it. */
  const withWaiting = (part: Part) => waiting?.part === part ? { ...part, pieces: [...part.pieces, ...waiting.pieces] } : part;
  return {
    hold: async () => { isHeld = true; },
    settle: async () => {
      isHeld = false;
      settleWaiting();
    },
    seal: async (chance, computer) => disk.seal ??= { sign: signFor(computer), secret: Buffer.from(chance.bytes(32)).toString('hex') },
    mark: async (area, chance) => marks[area] ??= (disk.marks ??= {})[area] = Buffer.from(chance.bytes(8)).toString('hex'),
    marks: async () => Object.values(marks),
    last: async () => latest,
    add: async (area, piece) => {
      if (!piece.text.isWellFormed()) return 'unreadable';
      const number = latest = next();
      const parts = disk.areas.get(area) ?? [];
      disk.areas.set(area, parts);
      const week = weekOf(piece.said, piece.came);
      const seen = last.of(area, week);
      let part = parts.findLast((one) => one.week === week);
      if (!part || !whole(part) || part.part < seen.part || highest(withWaiting(part)) < seen.number || part.packed || closedAt(withWaiting(part), piece.came, full)) {
        writing(disk, 'file');
        parts.push(part = { week, part: Math.max(part?.part ?? 0, seen.part) + 1, packed: false, pieces: [] });
      }
      if (isHeld) {
        if (waiting?.part !== part) settleWaiting();
        waiting ??= { part, pieces: [] };
        waiting.pieces.push({ ...structuredClone(piece), number });
      } else {
        writing(disk, 'records');
        part.pieces.push({ ...structuredClone(piece), number });
      }
      last.saw(area, nameOf(part), number);
      return { number, file: nameOf(part) };
    },
    after: async (area, name, number, most, room = Infinity) => {
      const part = partOf(area, name);
      if (!part) return 'gone';
      if (!whole(part)) return part.damaged === 'shut' ? 'shut' : 'damaged';
      const read: Read = { pieces: [], unread: [] };
      let bytes = 0;
      for (const one of part.pieces.filter((one) => one.number > number)) {
        const last = one === part.pieces.at(-1);
        if (last && part.damaged === 'chokes') throw new Error('ended over a piece');
        if (last && part.damaged) read.unread.push(one.number);
        else read.pieces.push(structuredClone(one));
        bytes += Buffer.byteLength(one.text);
        if (read.pieces.length + read.unread.length >= most || bytes >= room) break;
      }
      return read;
    },
    // Nothing of a file that could not be opened is held here.
    again: async () => {},
    namedBy: async (area, name, numbers) => {
      const part = partOf(area, name);
      if (!part || !whole(part) || part.damaged === 'about' && numbers.includes(part.pieces.at(-1)!.number)) return undefined;
      return part.pieces.filter((one) => numbers.includes(one.number)).flatMap((one) => (one.files ?? []).flatMap((file) => 'sum' in file ? [file.sum] : []));
    },
    numberAfter: async (area, name, number) => {
      const part = partOf(area, name);
      return part && whole(part) ? part.pieces.find((one) => one.number > number)?.number : undefined;
    },
    notedAfter: async (area, after, most) => wholeOf(area)
      .flatMap((part) => part.pieces.map(({ source, place, id, version, computer, names, files, sum, came, key, within, holds, number }) => ({ source, place, id, version, computer, names, ...files === undefined ? {} : { files }, sum, came, key, within, ...holds === undefined ? {} : { holds }, number, file: nameOf(part) })))
      .filter((one) => one.number > after).toSorted((a, b) => a.number - b.number).slice(0, most),
    files: async (area) => Object.fromEntries((disk.areas.get(area) ?? []).filter((part) => whole(part) || part.damaged === 'shut').map((part) => [nameOf(part), part.damaged === 'shut' ? Infinity : highest(part)])),
    all: async (area) => {
      const parts = disk.areas.get(area) ?? [];
      return parts.every(whole) ? Object.fromEntries(parts.map((part) => [nameOf(part), highest(part)])) : undefined;
    },
    expect: async (area, files) => { for (const [name, number] of Object.entries(files)) last.saw(area, name, number); },
    areas: async () => [...disk.areas.keys()].toSorted((a, b) => Number(isOlder(a)) - Number(isOlder(b))),
    these: async (area, name, numbers) => {
      settleWaiting();
      const part = partOf(area, name);
      const pieces = part && whole(part) ? part.pieces.filter((one) => !part.damaged || one !== part.pieces.at(-1)) : [];
      return structuredClone(pieces.filter(({ number }) => numbers.includes(number)));
    },
    remove: async (area, name, numbers) => {
      settleWaiting();
      const part = partOf(area, name);
      if (!part) return true;
      if (part.damaged) found.add(part);
      if (!whole(part) || disk.isRead) return false;
      writing(disk, 'file');
      disk.taken ??= new Map();
      disk.taken.set(`${area} ${name}`, [...disk.taken.get(`${area} ${name}`) ?? [], ...part.pieces.filter(({ number }) => numbers.includes(number)).map(({ number, computer, said, came }) => ({ number, computer, said, came }))]);
      part.pieces = part.pieces.filter(({ number }) => !numbers.includes(number));
      part.packed = part.pieces.length > 0;
      return true;
    },
    taken: async (area, name) => countsOf(area, disk.taken?.get(`${area} ${name}`) ?? []),
    tidy: async (now) => {
      if (disk.isRead) return false;
      for (const part of [...disk.areas.values()].flat()) {
        if (!whole(part) || part.packed || !closedAt(part, now, full)) continue;
        if (part.damaged) {
          found.add(part);
          continue;
        }
        writing(disk, 'file');
        part.packed = true;
        return true;
      }
      return false;
    },
    press: async (room) => {
      settleWaiting();
      const loose = [...disk.areas].filter(([area]) => isOlder(area)).flatMap(([, parts]) => parts).filter((part) => whole(part) && !part.damaged && !part.packed).toSorted((a, b) => size(b) - size(a));
      if (disk.isRead || loose.reduce((so, part) => so + size(part), 0) <= room) return false;
      writing(disk, 'file');
      loose[0]!.packed = true;
      return true;
    },
    close: () => { disk.held = false; },
  };
}
