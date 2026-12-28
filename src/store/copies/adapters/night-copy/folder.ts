import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { dirname } from 'node:path';
import { isSign } from '../../../../both/areas/offers.ts';
import { copyInto, isClosed, isDamage, isFromTheFile, isFull, openToWrite } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { apartOf, type Count } from '../../../records/offers.ts';
import type { Failure, Held, Kept, Night, Tried } from '../../domain/night.ts';
import type { NightCopy } from '../../ports/night-copy.ts';

const STEP = 1024 * 1024;
/** One step ends after so many bytes, or files. */
const BYTES = 64 * STEP;
const FILES = 500;
/** What stands beside the areas and cannot be made again. The orders come last. */
const FIRST = ['state.sqlite', 'key.pem', 'address.txt'];
const ORDERS = 'orders.sqlite';
const LISTING = 'copy.json';
/** The one that is being made, or waits for a word. The others are called by the number the counter had, with a letter when one before had the same. */
const OTHER = 'new';
const TAKEN = /^\d+[a-z]?$/;
const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder).toSorted() : [];
const sumOf = (text: string) => createHash('sha256').update(text).digest('hex');

function on<T>(path: string, flags: string, work: (file: number) => T) {
  const file = openSync(path, flags, 0o600);
  try {
    return work(file);
  } finally {
    closeSync(file);
  }
}
const settle = (path: string) => on(path, 'r', fsyncSync);

/** The checksum of a file, which is copied on the way when `to` is given. */
function summed(path: string, to?: number) {
  return on(path, 'r', (file) => {
    const sum = createHash('sha256');
    const room = Buffer.allocUnsafe(STEP);
    for (let size = readSync(file, room); size; size = readSync(file, room)) {
      const bytes = room.subarray(0, size);
      sum.update(bytes);
      if (to !== undefined) for (let at = 0; at < size;) at += writeSync(to, bytes, at);
    }
    return sum.digest('hex');
  });
}

type Look = (path: string, area: string) => { packed: boolean; counts: Count[]; unread: number } | 'damaged';
type Wanted = { path: string; area: string; is: 'records' | 'given' | 'files'; name: string };

/** `archive` is the whole of it, and `place` the folder of the copies, which has to be there. `look` reads a file of the records through. */
export function copiesIn(archive: string, place: string, look: Look): NightCopy & { close(): void } {
  const [closed, other] = [`${place}/closed`, `${place}/${OTHER}`];
  mkdirSync(archive, { recursive: true, mode: 0o700 });
  const state = openToWrite(`${archive}/state.sqlite`);
  state.exec('create table if not exists nights (what text primary key, said text not null) strict');
  /** What could not be noted, for the disk was full. It holds until this program ends. */
  const unsaid: Record<string, unknown> = {};

  /** A listing whose own checksum is not right is none. */
  const listingOf = (name: string): Night | undefined => {
    const path = `${place}/${name}/${LISTING}`;
    if (!existsSync(path)) return undefined;
    const { sum, night } = fieldsOf(fromJson(readFileSync(path, 'utf8')));
    return night && sum === sumOf(JSON.stringify(night)) ? night as Night : undefined;
  };
  const taken = () => namesIn(place).filter((name) => TAKEN.test(name))
    .flatMap((name) => { const night = listingOf(name); return night ? [{ name, night }] : []; }).toSorted((a, b) => a.night.at < b.night.at ? 1 : -1);

  /** What only the disk or a file can cause is told, and the copy that counts stays. */
  const orFailure = <T>(work: () => T): T | Failure => {
    if (!existsSync(place)) return 'away';
    try {
      return work();
    } catch (error) {
      if (isFull(error)) return 'full';
      if (!isFromTheFile(error) && (error as { syscall?: string }).syscall === undefined) throw error;
      return 'failed';
    }
  };

  let before = new Map<string, Kept>();
  let last: string | undefined;
  let left: Generator<Wanted> | undefined;

  const into = (path: string) => {
    const to = `${other}/${path}`;
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    return to;
  };
  const keptAt = (path: string, to: string): Kept => {
    settle(to);
    return { path, sum: summed(to), size: statSync(to).size };
  };
  const copied = (path: string) => {
    const to = into(path);
    copyInto(`${archive}/${path}`, to);
    return to;
  };
  /** By which a file that never changes is known without reading it. */
  const seenOf = (path: string) => { const { ino, size, mtimeMs } = statSync(path); return `${ino} ${size} ${mtimeMs}`; };
  const isThere = ({ sum, size }: Pick<Kept, 'sum' | 'size'>) => existsSync(`${closed}/${sum}`) && statSync(`${closed}/${sum}`).size === size;
  const linked = (one: Kept) => {
    linkSync(`${closed}/${one.sum}`, into(one.path));
    return one;
  };
  /** Copied once under its checksum, and read back. Nothing when what was read back is not what was read. */
  const once = (path: string, wanted?: string) => {
    const half = `${closed}/${OTHER}`;
    const sum = on(half, 'w', (file) => {
      const sum = summed(`${archive}/${path}`, file);
      fsyncSync(file);
      return sum;
    });
    if (wanted !== undefined && sum !== wanted || summed(half) !== sum) return undefined;
    renameSync(half, `${closed}/${sum}`);
    return { path, sum, size: statSync(`${closed}/${sum}`).size, once: true as const };
  };
  /** What the last night had of a file that cannot be read any more. */
  const older = (path: string): Kept[] => {
    const one = before.get(path);
    if (!one || last === undefined) return [];
    if (!one.once) {
      const to = into(path);
      const sum = on(to, 'w', (file) => summed(`${place}/${last}/${path}`, file));
      return sum === one.sum && keptAt(path, to).sum === sum ? [{ ...one, older: true }] : [];
    }
    return isThere(one) ? [linked({ ...one, older: true, seen: undefined })] : [];
  };

  const ofRecords = ({ path, area, name }: Wanted): Kept[] => {
    const from = `${archive}/${path}`;
    const known = before.get(path);
    if (known?.once && known.seen === seenOf(from) && isThere(known)) return [linked(known)];
    const records = { area, file: name.replace('.sqlite', '') };
    const found = look(from, area);
    if (found === 'damaged' || found.packed && found.unread) return older(path);
    if (found.packed && isClosed(from)) {
      const seen = seenOf(from);
      const one = once(path);
      return one ? [linked({ ...one, seen, records, counts: found.counts })] : older(path);
    }
    const to = copied(path);
    const back = look(to, area);
    return back === 'damaged' ? older(path) : [{ ...keptAt(path, to), records, counts: back.counts }];
  };
  const ofGiven = ({ path }: Wanted): Kept[] => {
    try {
      return [keptAt(path, copied(path))];
    } catch (error) {
      if (!isDamage(error)) throw error;
      rmSync(`${other}/${path}`, { force: true });
      return older(path);
    }
  };
  /** It is called by its checksum. */
  const ofFiles = ({ path, area, name }: Wanted): Kept[] => {
    const there = { path, sum: name, size: statSync(`${archive}/${path}`).size, once: true as const };
    const one = isThere(there) ? there : once(path, name);
    return one ? [{ ...linked(one), counts: [{ area, things: 1 }] }] : older(path);
  };
  const HOW = { records: ofRecords, given: ofGiven, files: ofFiles };
  const NAMES = { records: /^\d{4}-\d\d-\d\d\.\d+\.sqlite$/, given: /^\d{4}-\d\d-\d\d\.sqlite$/, files: /^[\da-f]{64}$/ };

  /**
   * Each folder is looked at when its turn comes. What is kept apart comes after all else, for a thing is put there before it
   * leaves its area, and a file after the records that may name it.
   */
  function* wanted(): Generator<Wanted> {
    const signs = namesIn(`${archive}/areas`).filter(isSign);
    for (const area of [...signs, ...signs.map(apartOf)]) {
      for (const is of ['records', 'given', 'files'] as const) {
        for (const name of namesIn(`${archive}/areas/${area}/${is}`)) if (NAMES[is].test(name)) yield { path: `areas/${area}/${is}/${name}`, area, is, name };
      }
    }
  }

  return {
    last: async () => taken()[0]?.night,
    other: async () => listingOf(OTHER),
    begin: async () => orFailure(() => {
      rmSync(other, { recursive: true, force: true });
      mkdirSync(closed, { recursive: true, mode: 0o700 });
      mkdirSync(other, { mode: 0o700 });
      const [one] = taken();
      last = one?.name;
      before = new Map(one?.night.files.map((file) => [file.path, file]));
      left = wanted();
      return FIRST.filter((name) => existsSync(`${archive}/${name}`)).map((name) => {
        if (name.endsWith('.sqlite')) return keptAt(name, copied(name));
        const to = into(name);
        on(to, 'w', (file) => summed(`${archive}/${name}`, file));
        return keptAt(name, to);
      });
    }),
    more: async () => orFailure(() => {
      const files: Kept[] = [];
      for (let [bytes, looked] = [0, 0]; bytes < BYTES && looked < FILES; looked++) {
        const next = left?.next().value as Wanted | undefined;
        if (!next) return files.length ? files : 'done';
        const kept = HOW[next.is](next);
        files.push(...kept);
        if (next.is !== 'files') bytes += kept.reduce((so, { size }) => so + size, 0);
      }
      return files;
    }),
    end: async (night) => orFailure(() => {
      const files = [...night.files, ...existsSync(`${archive}/${ORDERS}`) ? [keptAt(ORDERS, copied(ORDERS))] : []];
      const made = { ...night, files };
      for (const folder of new Set([closed, ...files.map(({ path }) => dirname(`${other}/${path}`))])) settle(folder);
      on(`${other}/${LISTING}.half`, 'w', (file) => {
        writeFileSync(file, JSON.stringify({ sum: sumOf(JSON.stringify(made)), night: made }));
        fsyncSync(file);
      });
      renameSync(`${other}/${LISTING}.half`, `${other}/${LISTING}`);
      settle(other);
      return made;
    }),
    take: async () => orFailure(() => {
      const night = listingOf(OTHER);
      if (!night) return 'failed';
      const { n } = state.prepare('select coalesce(max(upto), 0) as n from numbers').get() as { n: number };
      const name = ['', ...'bcdefgh'].map((letter) => `${n}${letter}`).find((one) => !existsSync(`${place}/${one}`))!;
      renameSync(other, `${place}/${name}`);
      settle(place);
      for (const one of namesIn(place)) if (TAKEN.test(one) && one !== name) rmSync(`${place}/${one}`, { recursive: true });
      const named = new Set(night.files.map(({ sum }) => sum));
      for (const one of namesIn(closed)) if (!named.has(one)) rmSync(`${closed}/${one}`);
      return undefined;
    }),
    noted: async () => {
      const rows = state.prepare('select what, said from nights').all() as { what: string; said: string }[];
      return { ...Object.fromEntries(rows.map(({ what, said }) => [what, fromJson(said)])), ...unsaid } as { tried?: Tried; held?: Held };
    },
    note: async (what) => {
      for (const [name, said] of Object.entries(what)) {
        try {
          state.prepare('insert into nights values (?, ?) on conflict (what) do update set said = excluded.said').run(name, JSON.stringify(said));
          delete unsaid[name];
        } catch (error) {
          if (!isFull(error)) throw error;
          unsaid[name] = said;
        }
      }
    },
    close: () => state.close(),
  };
}
