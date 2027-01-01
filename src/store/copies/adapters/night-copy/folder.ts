import { existsSync, fsyncSync, linkSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isSign } from '../../../../both/areas/offers.ts';
import { copyInto, holdAlone, isClosed, isFull, openToWrite } from '../../../../both/database.ts';
import { fromJson } from '../../../../both/json.ts';
import { apartOf, type Count } from '../../../records/offers.ts';
import type { Kept, Lost, Noted } from '../../domain/night.ts';
import type { NightCopy } from '../../ports/night-copy.ts';
import { BYTES, CLOSED, copyFlushed, dropOther, FILES, isUnreadable, LISTING, listing, namesIn, on, ORDERS, orFailure, OTHER, settle, summed, TAKEN, takenIn } from './bytes.ts';

/** What stands beside the areas and cannot be made again. The orders come last. */
const FIRST = ['state.sqlite', 'key.pem'];

type Look = (path: string, area: string) => { packed: boolean; counts: Count[]; unread: number } | 'damaged';
type Wanted = { path: string; area: string; is: 'vectors' | 'records' | 'given' | 'files'; name: string };

/** Before the writer opens anything: a copy that was cut short may hold the last bytes of the disk, and then nothing here could be opened. One that is whole may wait for a word. */
export function dropCutShort(archive: string, place: string) {
  if (!existsSync(`${place}/${OTHER}`) || listing.of(`${place}/${OTHER}`)) return;
  const alone = holdAlone(`${archive}/writer.sqlite`);
  try {
    dropOther(place);
  } finally {
    alone.close();
  }
}

/** Where the copy that counts has this file, when it has it. */
export function lastOf(place: string, path: string) {
  const found = `${place}/${takenIn(place)[0]?.name}/${path}`;
  return existsSync(found) ? found : undefined;
}

/** `archive` is the whole of it, and `place` the folder of the copies, which has to be there. `look` reads a file of the records through. */
export function copiesIn(archive: string, place: string, look: Look): NightCopy & { close(): void } {
  const [closed, other] = [`${place}/${CLOSED}`, `${place}/${OTHER}`];
  mkdirSync(archive, { recursive: true, mode: 0o700 });
  const state = openToWrite(`${archive}/state.sqlite`);
  state.exec('create table if not exists nights (what text primary key, said text not null) strict');
  /** What could not be noted, for the disk was full. It holds until this program ends. */
  const unsaid: Record<string, unknown> = {};

  let before = new Map<string, Kept>();
  let last: string | undefined;
  let left: Generator<Wanted> | undefined;
  /** So many bytes were copied of this one, and so many were to be copied when it was begun. */
  let [copiedSoFar, planned] = [0, 0];

  const into = (path: string) => {
    const to = `${other}/${path}`;
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    return to;
  };
  const keptAt = (path: string, to: string): Kept => {
    settle(to);
    const { size } = statSync(to);
    copiedSoFar += size;
    return { path, sum: summed(to), size };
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
    const sum = copyFlushed(`${archive}/${path}`, half);
    if (wanted !== undefined && sum !== wanted || summed(half) !== sum) return undefined;
    renameSync(half, `${closed}/${sum}`);
    const { size } = statSync(`${closed}/${sum}`);
    copiedSoFar += size;
    return { path, sum, size, once: true as const };
  };
  /** What the last night had of a file that cannot be read any more. */
  const older = (path: string, records?: Lost['records']): (Kept | Lost)[] => {
    // The night before may have only the original of one that was made smaller since.
    if (!before.has(path) && path.endsWith('.webp')) return older(path.slice(0, path.indexOf('.')), records);
    const [one, lost] = [before.get(path), [{ path, lost: true as const, ...records ? { records } : {} }]];
    if (!one || last === undefined) return lost;
    if (!one.once) {
      const to = into(path);
      const sum = copyFlushed(`${place}/${last}/${path}`, to);
      return sum === one.sum && keptAt(path, to).sum === sum ? [{ ...one, older: true }] : lost;
    }
    return isThere(one) ? [linked({ ...one, older: true, seen: undefined })] : lost;
  };

  const ofRecords = ({ path, area, name }: Wanted): (Kept | Lost)[] => {
    const from = `${archive}/${path}`;
    const known = before.get(path);
    if (known?.once && known.seen === seenOf(from) && isThere(known)) return [linked(known)];
    const records = { area, file: name.replace('.sqlite', '') };
    const found = look(from, area);
    if (found === 'damaged' || found.packed && found.unread) return older(path, records);
    if (found.packed && isClosed(from)) {
      const seen = seenOf(from);
      const one = once(path);
      return one ? [linked({ ...one, seen, records, counts: found.counts })] : older(path, records);
    }
    const to = copied(path);
    const back = look(to, area);
    return back === 'damaged' ? older(path, records) : [{ ...keptAt(path, to), records, counts: back.counts, ...back.unread ? { unread: back.unread } : {} }];
  };
  const ofGiven = ({ path }: Wanted): (Kept | Lost)[] => [keptAt(path, copied(path))];
  /** It is called by its checksum, and a smaller form by that of its original and its own. */
  const ofFiles = (wanted: Wanted): (Kept | Lost)[] => {
    const { path, area, name } = wanted;
    const [original = name, own = name] = name.split('.');
    const plain = `areas/${area}/files/${original}`;
    // The original may have come back since the folder was looked at.
    if (own !== original && !existsSync(`${archive}/${path}`) && existsSync(`${archive}/${plain}`)) return ofFiles({ ...wanted, path: plain, name: original });
    const there = { path, sum: own, size: statSync(`${archive}/${path}`).size, once: true as const };
    const one = isThere(there) ? there : once(path, own);
    return one ? [{ ...linked(one), counts: [{ area, things: 1 }] }] : older(path);
  };
  /** One in which nothing changes any more is linked, and the others are copied each night. */
  const ofVectors = ({ path }: Wanted): (Kept | Lost)[] => {
    const from = `${archive}/${path}`;
    const known = before.get(path);
    if (known?.once && known.seen === seenOf(from) && isThere(known)) return [linked(known)];
    const seen = seenOf(from);
    const one = isClosed(from) ? once(path) : undefined;
    return [one ? linked({ ...one, seen }) : keptAt(path, copied(path))];
  };
  const HOW = { vectors: ofVectors, records: ofRecords, given: ofGiven, files: ofFiles };
  /** One that cannot be read keeps no other one out of the copy. */
  const orOlder = (one: Wanted): (Kept | Lost)[] => {
    const records = one.is === 'records' ? { area: one.area, file: one.name.replace('.sqlite', '') } : undefined;
    const tried = (path: string, work: () => (Kept | Lost)[]) => {
      try {
        return work();
      } catch (error) {
        if (!isUnreadable(path, error)) throw error;
        for (const end of ['', '-journal', '-wal', '-shm']) rmSync(`${other}/${one.path}${end}`, { force: true });
        return undefined;
      }
    };
    return tried(`${archive}/${one.path}`, () => HOW[one.is](one)) ?? tried(`${place}/${last}/${one.path}`, () => older(one.path, records)) ?? [{ path: one.path, lost: true, ...records ? { records } : {} }];
  };
  const NAMES = { vectors: /^\d{4}-\d\d-\d\d\.sqlite$/, records: /^\d{4}-\d\d-\d\d\.\d+\.sqlite$/, given: /^\d{4}-\d\d-\d\d\.sqlite$/, files: /^[\da-f]{64}(\.[\da-f]{64}\.webp)?$/ };

  /**
   * Each folder is looked at when its turn comes. What is kept apart comes after all else, for a thing is put there before it
   * leaves its area, and a file after the records that may name it. The numbers for the search by meaning come before the records, for they name things by numbers that are given anew once the archive went back.
   */
  function* wanted(): Generator<Wanted> {
    const signs = namesIn(`${archive}/areas`).filter(isSign);
    for (const area of [...signs, ...signs.map(apartOf)]) {
      for (const is of ['vectors', 'records', 'given', 'files'] as const) {
        for (const name of namesIn(`${archive}/areas/${area}/${is}`)) if (NAMES[is].test(name)) yield { path: `areas/${area}/${is}/${name}`, area, is, name };
      }
    }
  }

  const lastOne = () => {
    const [one] = takenIn(place);
    return { name: one?.name, files: new Map(one?.night.files.map((file) => [file.path, file])) };
  };
  /** What a copy that begins now has to copy. As much as it could be, for a file that is copied has no empty pages. */
  const toCopy = () => {
    const { files } = lastOne();
    let bytes = 0;
    for (const { path, is, name } of wanted()) {
      const from = `${archive}/${path}`;
      const { size } = statSync(from);
      const known = files.get(path);
      const isKnown = is === 'files' ? isThere({ sum: name.split('.')[1] ?? name, size }) : known?.once && known.seen === seenOf(from) && isThere(known);
      if (!isKnown) bytes += size + (existsSync(`${from}-wal`) ? statSync(`${from}-wal`).size : 0);
    }
    return bytes;
  };

  /** The moment of the copy that counted when its listings were last read, and by what they were then. */
  let counted: { by: string; at: string | undefined } | undefined;
  const stands = () => {
    const by = namesIn(place).filter((name) => TAKEN.test(name)).map((name) => {
      const listed = statSync(`${place}/${name}/${LISTING}`, { throwIfNoEntry: false });
      return `${name} ${listed?.size} ${listed?.mtimeMs}`;
    }).join();
    if (counted?.by !== by) counted = { by, at: takenIn(place)[0]?.night.at };
    return counted.at;
  };

  return {
    stands: async () => {
      const at = orFailure(place, stands);
      return at === 'away' || at === 'full' || at === 'failed' ? undefined : at;
    },
    last: async () => takenIn(place)[0]?.night,
    other: async () => listing.of(other),
    needs: async () => orFailure(place, () => left ? Math.max(0, planned - copiedSoFar) : toCopy()),
    begin: async () => orFailure(place, () => {
      [planned, copiedSoFar] = [toCopy(), 0];
      rmSync(other, { recursive: true, force: true });
      mkdirSync(closed, { recursive: true, mode: 0o700 });
      mkdirSync(other, { mode: 0o700 });
      ({ name: last, files: before } = lastOne());
      left = wanted();
      return FIRST.filter((name) => existsSync(`${archive}/${name}`)).map((name) => {
        if (name.endsWith('.sqlite')) return keptAt(name, copied(name));
        const to = into(name);
        copyFlushed(`${archive}/${name}`, to);
        return keptAt(name, to);
      });
    }),
    more: async () => orFailure(place, () => {
      const files: (Kept | Lost)[] = [];
      const from = copiedSoFar;
      for (let looked = 0; copiedSoFar - from < BYTES && looked < FILES; looked++) {
        const next = left?.next().value as Wanted | undefined;
        if (!next) return files.length ? files : 'done';
        files.push(...orOlder(next));
      }
      return files;
    }),
    end: async (night) => orFailure(place, () => {
      const files = [...night.files, ...existsSync(`${archive}/${ORDERS}`) ? [keptAt(ORDERS, copied(ORDERS))] : []];
      const made = { ...night, files };
      for (const folder of new Set([closed, ...files.map(({ path }) => dirname(`${other}/${path}`))])) settle(folder);
      on(`${other}/${LISTING}.half`, 'w', (file) => {
        writeFileSync(file, listing.text(made));
        fsyncSync(file);
      });
      renameSync(`${other}/${LISTING}.half`, `${other}/${LISTING}`);
      settle(other);
      return made;
    }),
    drop: async () => {
      left = undefined;
      orFailure(place, () => dropOther(place));
    },
    take: async () => orFailure(place, () => {
      left = undefined;
      const night = listing.of(other);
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
      return { ...Object.fromEntries(rows.map(({ what, said }) => [what, fromJson(said)])), ...unsaid } as Noted;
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
