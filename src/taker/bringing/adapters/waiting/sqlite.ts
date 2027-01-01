import { chmodSync, mkdirSync, readdirSync } from 'node:fs';
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { holdAlone, isFull, openKept, shrinkStep } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Batch, Conversation, Copy, Noted, Word } from '../../domain/copy.ts';
import type { Waiting } from '../../ports/waiting.ts';

const TABLES = `
  create table if not exists copies (number integer primary key autoincrement, about text not null) strict;
  create table if not exists stretches (copy integer not null, start integer not null, size integer not null, bytes blob not null, primary key (copy, start)) strict;
  create table if not exists conversations (id text primary key, about text not null) strict, without rowid;
  create table if not exists words (id text primary key, about text not null) strict, without rowid;
  create table if not exists marked (id integer primary key, about text not null) strict;
  create table if not exists places (id integer primary key, name text not null unique) strict;
  create table if not exists noted (place integer not null, row text not null, stay text not null, says text not null, primary key (place, row)) strict, without rowid`;
/** More than a stretch has, pressed or not, and more than Node cuts from a buffer that others share. */
const CHUNK = 512 * 1024;
/** So many bytes of what is gone are taken away at once, and from so many copies, so that each call is over in a moment and its journal small. */
const GONE = 4 * 1024 * 1024;
const COPIES = 256;
/** So many free pages go back to the disk at once. */
const PAGES = 1024;
const HOW = { params: { [constants.ZSTD_c_checksumFlag]: 1 }, chunkSize: CHUNK };
/** Gives the memory back at once. Left to Node, it would keep up to 60 MB of such bytes that nobody needs any more. */
const free = ({ buffer }: Uint8Array) => { if (buffer.byteLength === CHUNK) (buffer as ArrayBuffer).transfer(0); };

export function waitingIn(folder: string): Waiting & { close(): void } {
  mkdirSync(folder, { recursive: true });
  // Somebody may have made it before, for everybody to read.
  chmodSync(folder, 0o700);
  // Two takers would each note how far the other had come.
  const alone = holdAlone(`${folder}/taker.sqlite`);
  const file = openKept(`${folder}/waiting.sqlite`, TABLES);
  let given: Uint8Array = new Uint8Array();
  const orFull = <T>(does: () => T) => {
    file.exec('begin immediate');
    try {
      const done = does();
      file.exec('commit');
      return done;
    } catch (error) {
      // SQLite takes some of them back by itself.
      if (file.isTransaction) file.exec('rollback');
      if (!isFull(error)) throw error;
      return 'full';
    }
  };
  /** The copies of which something may be gone and still there. */
  const pending = new Set((file.prepare("select number from copies where json_extract(about, '$.kept') > 0").all() as { number: number }[]).map(({ number }) => number));
  const sweep = () => {
    const done: number[] = [];
    const of = file.prepare("select start, length(bytes) as length from stretches where copy = ?1 and start + size <= (select json_extract(about, '$.kept') from copies where number = ?1) order by start");
    const take = file.prepare('delete from stretches where copy = ? and start = ?');
    let taken = 0;
    const said = orFull(() => {
      for (const number of pending) {
        if (done.length >= COPIES) return;
        for (const { start, length } of of.all(number) as { start: number; length: number }[]) {
          take.run(number, start);
          if ((taken += length) >= GONE) return;
        }
        done.push(number);
      }
    });
    if (said !== 'full') for (const number of done) pending.delete(number);
    return said;
  };
  const stretchAt = (number: number, from: number): Uint8Array | 'damaged' => {
    const { about } = file.prepare('select about from copies where number = ?').get(number) as { about: string };
    if (from >= (fieldsOf(fromJson(about)) as Copy).read) return new Uint8Array();
    const stretch = file.prepare('select start, size, bytes from stretches where copy = ? and start <= ? order by start desc limit 1').get(number, from) as { start: number; size: number; bytes: Uint8Array } | undefined;
    if (!stretch || stretch.start + stretch.size <= from) return 'damaged';
    try {
      const all = zstdDecompressSync(stretch.bytes, { chunkSize: CHUNK });
      return all.length === stretch.size ? all.subarray(from - stretch.start) : 'damaged';
    } catch {
      // The checksum in the stretch does not fit its bytes.
      return 'damaged';
    }
  };
  return {
    all: async () => ({
      copies: (file.prepare('select number, about from copies order by number').all() as { number: number; about: string }[]).map(({ number, about }) => ({ ...fieldsOf(fromJson(about)) as Omit<Copy, 'number'>, number })),
      conversations: new Map((file.prepare('select id, about from conversations').all() as { id: string; about: string }[]).map(({ id, about }) => [id, fieldsOf(fromJson(about)) as Conversation])),
      words: new Map((file.prepare('select id, about from words').all() as { id: string; about: string }[]).map(({ id, about }) => [id, fieldsOf(fromJson(about)) as Word])),
      aside: readdirSync(folder).filter((name) => /^waiting\.sqlite\.damaged-\d+$/.test(name)).length,
    }),
    keep: async ({ number: known, ...about }, bytes, rows) => orFull(() => {
      const number = known || Number(file.prepare("insert into copies (about) values ('')").run().lastInsertRowid);
      file.prepare('update copies set about = ? where number = ?').run(JSON.stringify(about), number);
      if (rows?.size) {
        const { id } = file.prepare('insert into places (name) values (?) on conflict (name) do update set name = name returning id').get(about.place) as { id: number };
        const note = file.prepare('insert into noted values (?, ?, ?, ?) on conflict (place, row) do update set says = excluded.says');
        for (const [row, { stay, says }] of rows) note.run(id, row, stay, says);
      }
      if (!bytes?.length) return number;
      const pressed = zstdCompressSync(bytes, HOW);
      try {
        file.prepare('insert into stretches values (?, ?, ?, ?)').run(number, about.read - bytes.length, bytes.length, pressed);
      } finally {
        free(pressed);
      }
      return number;
    }),
    noted: async (place, rows) => {
      const note = file.prepare('select stay, says from noted where place = (select id from places where name = ?) and row = ?');
      return new Map(rows.flatMap((row): [string, Noted][] => {
        const one = note.get(place, row) as Noted | undefined;
        return one ? [[row, { ...one }]] : [];
      }));
    },
    forget: async (place) => orFull(() => {
      file.prepare("update noted set says = '' where place = (select id from places where name = ?)").run(place);
      return 'forgotten' as const;
    }),
    knows: async (id, about) => orFull(() => {
      file.prepare('insert into conversations values (?, ?) on conflict (id) do update set about = excluded.about').run(id, JSON.stringify(about));
      return 'known' as const;
    }),
    says: async (words) => orFull(() => {
      const [note, takeBack] = [file.prepare('insert into words values (?, ?) on conflict (id) do update set about = excluded.about'), file.prepare('delete from words where id = ?')];
      for (const [id, word] of words) if (word) note.run(id, JSON.stringify(word)); else takeBack.run(id);
      return 'said' as const;
    }),
    read: async (number, from) => {
      free(given);
      const all = stretchAt(number, from);
      if (all !== 'damaged') given = all;
      return all;
    },
    readBeside: async (number, from) => {
      const all = stretchAt(number, from);
      if (all === 'damaged') return all;
      const own = new Uint8Array(all);
      free(all);
      return own;
    },
    gap: async () => (file.prepare('select about from marked where id = 2').get() as { about: string } | undefined)?.about ?? '',
    gapped: async (name) => orFull(() => {
      file.prepare('insert into marked values (2, ?) on conflict (id) do update set about = excluded.about').run(name);
      return 'noted' as const;
    }),
    batch: async () => {
      const noted = file.prepare('select about from marked where id = 1').get() as { about: string } | undefined;
      return noted && fieldsOf(fromJson(noted.about)) as Batch;
    },
    batched: async (batch) => orFull(() => {
      if (batch) file.prepare('insert into marked values (1, ?) on conflict (id) do update set about = excluded.about').run(JSON.stringify(batch));
      else file.prepare('delete from marked where id = 1').run();
      return 'noted' as const;
    }),
    letGo: async ({ number, ...about }) => {
      const said = orFull(() => {
        file.prepare('update copies set about = ? where number = ?').run(JSON.stringify(about), number);
        return 'gone' as const;
      });
      if (said === 'gone') pending.add(number);
      return said;
    },
    shrink: async () => {
      try {
        if (pending.size && sweep() === 'full') return 'done';
        const left = shrinkStep(file, PAGES);
        return pending.size || left ? 'more' : 'done';
      } catch (error) {
        if (!isFull(error)) throw error;
        return 'done';
      }
    },
    close: () => {
      file.close();
      alone.close();
    },
  };
}
