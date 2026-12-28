import { createHash } from 'node:crypto';
import { isDamage, isFull, settleJournal } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import { fromJson } from '../../../../both/json.ts';
import type { Chance } from '../../../../both/time/offers.ts';
import { SIGN_LETTERS, listed, numberAt, placeOf, shownOf, signFrom, tailOf, type Entry, type Twin } from '../../domain/entry.ts';
import { BESIDE } from '../../domain/words.ts';
import type { Attempt, IndexWriting, Known } from '../../ports/index-writing.ts';
import { FORM, type File, type IndexFiles } from '../index/files.ts';
import { TABLES } from './tables.ts';

type Listing = { number: number; at: number; source: string; computer: string; title: string | null; text: string | null; sign: string | null; listed: Uint8Array | null };
type Place = { id: number; source: string };

const checksum = (words: readonly string[]) => createHash('sha256').update(words.join('\n')).digest().subarray(0, 8);

/** Which of the things of these conversations are shown now, by their ids, and what that changes in the list of words. */
function listAgain(file: File, touched: Map<string, Place & { thing: string | null }>, chance: Chance) {
  const twins = file.prepare('select number, version, hex(sum) as sum, text is not null as said, listed is not null as listed from things where conversation = ? and id = ? and given is null');
  const called = file.prepare('select number, listed is not null as listed, title, given from things where conversation = ? and given is not null order by given desc, number desc');
  const changes: { number: number; put: boolean }[] = [];
  const compare = (all: { number: number; listed: number }[], shown: number[]) => {
    for (const one of all) if (!!one.listed !== shown.includes(one.number)) changes.push({ number: one.number, put: !one.listed });
  };
  for (const { id, source, thing } of touched.values()) {
    if (thing === null) {
      // The newest title of a person counts, else that of a program. It was said when it was first given.
      const all = called.all(id) as { number: number; listed: number; title: string; given: number }[];
      const same = all.filter((one) => one.title === all[0]!.title && one.given === all[0]!.given);
      compare(all, same.slice(-1).map(({ number }) => number));
    } else {
      const all = twins.all(id, thing) as (Twin & { said: number; listed: number })[];
      compare(all, shownOf(source, all).filter((number) => all.find((one) => one.number === number)!.said));
    }
  }
  return change(file, changes, chance);
}

/** SQLite writes all it holds in its memory to the disk whenever a place comes that lies before the last one, so they go in their order. */
function change(file: File, changes: { number: number; put: boolean }[], chance: Chance) {
  const read = file.prepare('select number, at, source, computer, title, text, sign, listed from things join conversations on conversations.id = conversation where number = ?');
  const put = file.prepare('insert into words (rowid, text, about) values (?, ?, ?)');
  const take = file.prepare("insert into words (words, rowid, text, about) values ('delete', ?, ?, ?)");
  const mark = file.prepare('update things set sign = ?, listed = ? where number = ?');
  const when = file.prepare('select at from things where number = ?');
  const gone: { number: number; sign: string }[] = [];
  const placed = changes.map((one) => ({ ...one, place: placeOf(when.get(one.number)!.at as number, one.number) }));
  for (const one of placed.toSorted((a, b) => a.place - b.place)) {
    const row = read.get(one.number) as Listing;
    const sign = one.put ? signFrom(chance.bytes(SIGN_LETTERS)) : row.sign!;
    const words = listed({ source: row.source, computer: row.computer, title: row.title ?? '', text: row.text ?? '', sign });
    const sum = checksum(words);
    if (one.put) {
      put.run(one.place, ...words);
      mark.run(sign, sum, one.number);
    } else {
      // Other words than those that went in would leave some behind, and SQLite would not say so.
      if (!sum.equals(row.listed!)) throw fault('an index whose words were read in another way');
      take.run(one.place, ...words);
      mark.run(null, null, one.number);
      gone.push({ number: one.number, sign: tailOf(sign) });
    }
  }
  return gone;
}

/** `filesOf` gives the files of an area by its sign. */
export function wordsInto(filesOf: (area: string) => IndexFiles, chance: Chance, form: number = FORM): IndexWriting {
  const open = new Map<string, File>();
  /** What is damaged, or cannot let go of a text, goes as a whole. */
  const giveUp = (area: string, error: unknown) => {
    if (!isDamage(error) && (error as Error).name !== 'Fault') return;
    const file = open.get(area);
    if (file) filesOf(area).close(file);
    open.delete(area);
    filesOf(area).remove(form);
  };
  /** The whole of it or nothing. */
  const on = <T>(area: string, work: (file: File) => T): T => {
    const files = filesOf(area);
    try {
      if (files.isReported(form)) throw fault('a damaged index');
      let file = open.get(area);
      if (!file) open.set(area, file = files.open(form));
      file.exec('begin immediate');
      try {
        if (!file.prepare('select 1 from sqlite_master').get()) file.exec(TABLES);
        const done = work(file);
        file.exec('commit');
        return done;
      } finally {
        if (file.isTransaction) file.exec('rollback');
      }
    } catch (error) {
      giveUp(area, error);
      throw error;
    }
  };
  const fits = (work: () => void) => {
    try {
      work();
    } catch (error) {
      if (!isFull(error)) throw error;
      return 'full';
    }
  };
  const put = (area: string, work: (file: File) => void) => fits(() => on(area, work));
  const fileOf = (file: File, name: string) => (file.prepare('insert into files (name, upto, last) values (?, 0, 0) on conflict (name) do update set name = name returning id').get(name) as { id: number }).id;

  return {
    files: async (area) => on(area, (file) => Object.fromEntries((file.prepare("select name, upto, last, passed, max(upto, coalesce((select max(number) from things where file = files.id), 0)) as highest, (select min(number) from things where missing = 'damaged' and file = files.id) as damaged from files").all() as { name: string; upto: number; last: number; highest: number; passed: Known['passed'] | null; damaged: number | null }[])
      .map(({ name, upto, last, highest, passed, damaged }) => [name, { upTo: upto, last, highest, ...passed ? { passed } : {}, ...damaged === null ? {} : { damaged } }]))),
    note: async (area, files) => put(area, (file) => {
      const put = file.prepare('insert into files (name, upto, last, passed) values (?, 0, ?, ?) on conflict (name) do update set last = excluded.last, passed = excluded.passed');
      for (const [name, { last, passed }] of Object.entries(files)) put.run(name, last, passed ?? null);
    }),
    attempt: async (area, name) => on(area, (file) => fromJson((file.prepare('select attempt from files where name = ?').get(name) as { attempt: string | null } | undefined)?.attempt ?? '') as Attempt | undefined),
    begin: async (area, name, attempt) => put(area, (file) => { file.prepare('update files set attempt = ? where name = ?').run(JSON.stringify(attempt), name); }),
    add: async (area, name, upTo, entries, left, most) => put(area, (file) => {
      const id = fileOf(file, name);
      const conversation = file.prepare('insert into conversations (source, place) values (?, ?) on conflict (source, place) do update set place = place returning id');
      const put = file.prepare('insert into things (number, file, conversation, id, version, sum, names, computer, at, came, holds, given, title, text, missing) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (number) do nothing');
      const miss = file.prepare('insert into things (number, file, missing) values (?, ?, ?) on conflict (number) do update set missing = excluded.missing where missing is not null');
      const again = file.prepare("delete from things where number = ? and missing in ('damaged', 'failed')");
      const touched = new Map<string, Place & { thing: string | null }>();
      const known = new Map<string, number>();
      for (const one of entries) {
        again.run(one.number);
        const key = JSON.stringify([one.source, one.place]);
        const its = known.get(key) ?? (conversation.get(one.source, one.place) as { id: number }).id;
        known.set(key, its);
        put.run(one.number, id, its, one.id, one.version, Buffer.from(one.sum, 'hex'), one.names?.length ? JSON.stringify(one.names) : null, one.computer, one.at, one.came, one.holds ? JSON.stringify(one.holds) : null, one.given === undefined ? null : Number(one.given), one.title ?? null, one.text ?? null, one.unread ? 'unread' : null);
        const thing = one.given === undefined ? one.id : null;
        touched.set(JSON.stringify([its, thing]), { id: its, source: one.source, thing });
      }
      for (const { number, why } of left) miss.run(number, id, why);
      listAgain(file, touched, chance);
      file.prepare('update files set upto = max(upto, ?), last = max(last, ?), attempt = ? where id = ?').run(upTo, upTo, JSON.stringify({ after: upTo, most, times: 0 } satisfies Attempt), id);
    }),
    rewind: async (area, name, upTo) => put(area, (file) => { file.prepare('update files set upto = min(upto, ?) where name = ?').run(upTo, name); }),
    numbersIn: async (area, name, most) => on(area, (file) => file.prepare('select number from things where file = (select id from files where name = ?) limit ?').all(name, most).map((row) => row.number as number)),
    remove: async (area, numbers, signs) => {
      for (const other of filesOf(area).forms()) if (other !== form) filesOf(area).remove(other);
      return put(area, (file) => {
        const of = file.prepare('select conversation as id, source, iif(given is null, things.id, null) as thing, listed is not null as listed from things join conversations on conversations.id = conversation where number = ?');
        const touched = new Map<string, Place & { thing: string | null }>();
        const out: number[] = [];
        for (const number of numbers) {
          const its = of.get(number) as (Place & { thing: string | null; listed: number }) | undefined;
          if (!its) continue;
          touched.set(JSON.stringify([its.id, its.thing]), its);
          if (its.listed) out.push(number);
        }
        const gone = change(file, out.map((number) => ({ number, put: false })), chance);
        const away = file.prepare('delete from things where number = ?');
        if (numbers.filter((number) => away.run(number).changes).length) file.exec('update state set left = 1');
        listAgain(file, touched, chance);
        const left = file.prepare('delete from conversations where id = ? and not exists (select 1 from things where conversation = conversations.id)');
        for (const { id } of touched.values()) left.run(id);
        const keep = file.prepare('insert into gone (number, sign) values (?, ?) on conflict (number) do nothing');
        if (signs === 'kept') for (const { number, sign } of gone) keep.run(number, sign.toUpperCase());
      });
    },
    signsOf: async (area, numbers) => on(area, (file) => {
      const of = file.prepare('select sign from gone where number = ?');
      return numbers.flatMap((number) => (of.get(number) as { sign: string } | undefined)?.sign.toLowerCase() ?? []);
    }),
    letGo: async (area, numbers) => put(area, (file) => {
      const away = file.prepare('delete from gone where number = ?');
      for (const number of numbers) away.run(number);
    }) ?? fits(() => settleJournal(open.get(area)!)),
    anew: async (area) => {
      if (!on(area, (file) => file.prepare('select left from state').get()!.left)) return;
      if (!filesOf(area).hasRoom(form)) return 'full';
      return fits(() => {
        // Each page of the word index is found by the letters with which its first word began, also when that word is gone.
        // Only putting all parts together writes them again, and one part alone is left as it is, so there is always a second.
        on(area, (file) => file.exec(`insert into words (rowid, text, about) values (-1, '${BESIDE}', ''); insert into words (words) values ('optimize'); insert into words (words, rowid, text, about) values ('delete', -1, '${BESIDE}', '')`));
        try {
          open.set(area, filesOf(area).anew(form, open.get(area)!));
        } catch (error) {
          if (!open.get(area)!.isOpen) open.delete(area);
          giveUp(area, error);
          throw error;
        }
        on(area, (file) => file.exec('update state set left = 0'));
      });
    },
    drop: async (area, name) => put(area, (file) => { file.prepare('delete from files where name = ?').run(name); }),
    finish: async (area) => {
      let isFirst = false;
      const said = put(area, (file) => {
        isFirst = file.prepare('select whole from state').get()!.whole === null;
        file.exec('update state set whole = (select nullif(max(last), 0) from files) where whole is not (select nullif(max(last), 0) from files)');
      });
      // Those of an earlier form are no longer asked.
      if (!said && isFirst) for (const other of filesOf(area).forms()) if (other !== form) filesOf(area).remove(other);
      return said;
    },
  };
}
