import { createHash } from 'node:crypto';
import { isDamage, isFull, settleJournal } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import { fromJson } from '../../../../both/json.ts';
import type { Chance } from '../../../../both/time/offers.ts';
import type { Who } from '../../../../both/conversations/offers.ts';
import { BY_ID } from '../../../../both/conversations/offers.ts';
import { BY_ITS_ID, type Entry, IS_NOBODYS, ITS, SIGN_LETTERS, TITLES, type Twin, UNITS, backAsNumber, listed, placeOf, shownOf, signFrom, tailOf, unitAt } from '../../domain/entry.ts';
import { BESIDE } from '../../domain/words.ts';
import type { Attempt, IndexWriting, Known } from '../../ports/index-writing.ts';
import { FORM, type File, type IndexFiles } from '../index/files.ts';
import { LEFT_OUT, TABLES, WEEKS } from './tables.ts';

type Listing = { place: string; source: string; computer: string; title: string | null; project: string | null; who: Who; name: string | null; text: string; sign: string | null; listed: Uint8Array | null };
type Place = { id: number; source: string; thing: string | null };
const IS_LISTED = `exists (select 1 from units where ${ITS} and listed is not null)`;

/** Everything that says the same at the same time, with the things of which it is a text. */
const ALIKE = 'select conversation as id, source, things.id as thing from things join conversations on conversations.id = conversation where same = ?';
const touch = (touched: Map<string, Place>, { id, source, thing }: Place) => touched.set(JSON.stringify([id, thing]), { id, source, thing });

const checksum = (words: readonly string[], bytes = 8) => createHash('sha256').update(words.join('\n')).digest().subarray(0, bytes);

/** Which of the things of these conversations are shown now, by their ids, and what that changes in the list of words. */
function listAgain(file: File, touched: Map<string, Place>, chance: Chance) {
  const columns = `number, version, hex(sum) as sum, same, copied, exists (select 1 from units where ${ITS}) as said, ${IS_NOBODYS} as nobodys, ${IS_LISTED} as listed`;
  const twins = file.prepare(`select ${columns} from things where conversation = ? and id = ? and given is null`);
  const byId = file.prepare(`select ${columns} from things join conversations on conversations.id = conversation where ${BY_ITS_ID}`);
  // Of copies alone the first one stands.
  const elsewhere = file.prepare('select 1 from things where same = ? and (copied is null or number < ?) and (conversation, id) is not (?, ?)');
  const called = file.prepare(`select number, ${IS_LISTED} as listed, title, given from things where conversation = ? and given is not null order by ${TITLES}`);
  // By the number, for the texts of one thing may be met from each conversation in which one of them stands.
  const changes = new Map<number, boolean>();
  const compare = (all: { number: number; listed: number }[], shown: number[]) => {
    for (const one of all) if (!!one.listed !== shown.includes(one.number)) changes.set(one.number, !one.listed);
  };
  for (const { id, source, thing } of touched.values()) {
    if (thing === null) {
      // The newest title of a person counts, else that of a program. It was said when it was first given.
      const all = called.all(id) as { number: number; listed: number; title: string; given: number }[];
      const same = all.filter((one) => one.title === all[0]!.title && one.given === all[0]!.given).toSorted((a, b) => b.number - a.number);
      compare(all, same.slice(-1).map(({ number }) => number));
    } else {
      const all = (BY_ID.has(source) ? byId.all(source, thing, id) : twins.all(id, thing)) as (Twin & { said: number; listed: number; same: Uint8Array | null; copied: number | null })[];
      const stands = ({ number, said, same, copied }: typeof all[number]) => said && !(copied && elsewhere.get(same, number, id, thing));
      compare(all, shownOf(source, all).filter((number) => stands(all.find((one) => one.number === number)!)));
    }
  }
  return change(file, [...changes].map(([number, put]) => ({ number, put })), chance);
}

/** SQLite writes all it holds in its memory to the disk whenever a place comes that lies before the last one, so they go in their order. */
function change(file: File, changes: { number: number; put: boolean }[], chance: Chance) {
  const read = file.prepare(`select source, place, computer, title, project, who, units.name as name, text, sign, listed from units join things on number = unit / ${UNITS} join conversations on conversations.id = conversation where unit = ?`);
  const put = file.prepare('insert into words (rowid, text, about) values (?, ?, ?)');
  const take = file.prepare("insert into words (words, rowid, text, about) values ('delete', ?, ?, ?)");
  const mark = file.prepare('update units set sign = ?, listed = ? where unit = ?');
  const its = file.prepare(`select unit, at, listed is not null as listed from units join things on number = unit / ${UNITS} where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
  const gone: { unit: number; sign: string }[] = [];
  const placed = changes.flatMap(({ number, put }) => (its.all(number, number) as { unit: number; at: number; listed: number }[]).filter((one) => !!one.listed !== put).map(({ unit, at }) => ({ put, place: placeOf(at, unit) })));
  for (const one of placed.toSorted((a, b) => a.place - b.place)) {
    const unit = unitAt(one.place);
    const row = read.get(unit) as Listing;
    const sign = one.put ? signFrom(chance.bytes(SIGN_LETTERS)) : row.sign!;
    const words = listed({ ...row, sign });
    const sum = checksum(words);
    if (one.put) {
      put.run(one.place, ...words);
      mark.run(sign, sum, unit);
    } else {
      // Other words than those that went in would leave some behind, and SQLite would not say so.
      if (!sum.equals(row.listed!)) throw fault('an index whose words were read in another way');
      take.run(one.place, ...words);
      mark.run(null, null, unit);
      gone.push({ unit, sign: tailOf(sign) });
    }
  }
  return gone;
}

/** That this index was made from the archive as it is now. One of an earlier release does not say it, and belongs to the archive in which it lay. */
function isOfLife(file: File, life: string) {
  file.exec('create table if not exists life (name text not null) strict');
  const made = file.prepare('select name from life').get();
  if (!made) file.prepare('insert into life values (?)').run(life);
  return !made || made.name === life;
}

/** Writing a file anew took 12 ms for each MB on a fast disk. This allows a slow one eight times as long. */
const BYTES_A_MS = 10_000;

/** `filesOf` gives the files of an area by its sign. `life`: the name of the archive's own, another one since it went back to a copy. An index from before that has words that the archive no longer has, and goes. */
export function wordsInto(filesOf: (area: string) => IndexFiles, chance: Chance, form: number = FORM, life = ''): IndexWriting {
  const open = new Map<string, File>();
  const seen = new Map<string, string | undefined>();
  const close = (area: string) => {
    const file = open.get(area);
    open.delete(area);
    if (file?.isOpen) filesOf(area).close(file);
  };
  const opened = (area: string, files: IndexFiles) => {
    const file = files.open(form);
    open.set(area, file);
    seen.set(area, files.standsAs(form));
    return file;
  };
  const isInPlace = (area: string) => filesOf(area).standsAs(form) === seen.get(area);
  /** Within one step of the writer, so that nobody finds an index without the life it belongs to. */
  const begun = (area: string, files: IndexFiles): File => {
    const file = opened(area, files);
    file.exec('begin immediate');
    try {
      if (!file.prepare('select 1 from sqlite_master').get()) file.exec(TABLES);
      if (isOfLife(file, life)) {
        file.exec('commit');
        return file;
      }
    } finally {
      if (file.isTransaction) file.exec('rollback');
    }
    close(area);
    files.remove(form);
    return begun(area, files);
  };
  /** What is damaged, or cannot let go of a text, goes as a whole. */
  const giveUp = (area: string, error: unknown) => {
    if (!isDamage(error) && (error as Error).name !== 'Fault') return;
    close(area);
    filesOf(area).remove(form);
  };
  /** The whole of it or nothing. */
  const on = <T>(area: string, work: (file: File) => T): T => {
    const files = filesOf(area);
    try {
      if (files.isReported(form)) throw fault('a damaged index');
      // What is written into a file that somebody took away nobody finds.
      if (open.has(area) && !isInPlace(area)) close(area);
      const file = open.get(area) ?? begun(area, files);
      file.exec('begin immediate');
      try {
        if (!file.prepare("select 1 from sqlite_master where name = 'weeks'").get()) file.exec(WEEKS);
        if (!file.prepare("select 1 from sqlite_master where name = 'left_out'").get()) file.exec(LEFT_OUT);
        file.exec('create index if not exists by_thing on things (id)');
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
    needs: async (area) => {
      const forms = filesOf(area).forms();
      const before = forms.filter((one) => one < form).at(-1);
      return before === undefined || forms.includes(form) ? 0 : filesOf(area).sizeOf(before);
    },
    isThere: async () => [...open.keys()].every(isInPlace),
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
      const put = file.prepare('insert into things (number, file, conversation, id, version, sum, names, computer, at, came, holds, given, title, project, back, same, copied, missing) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (number) do nothing');
      const lacks = file.prepare('insert into lacking (number, lacks) values (?, ?)');
      const says = file.prepare('insert into units (unit, who, name, text) values (?, ?, ?, ?) on conflict (unit) do nothing');
      const alike = file.prepare(ALIKE);
      const miss = file.prepare('insert into things (number, file, missing) values (?, ?, ?) on conflict (number) do update set missing = excluded.missing where missing is not null');
      const again = file.prepare('delete from things where number = ? and missing is not null');
      const silent = file.prepare(`delete from units where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
      const touched = new Map<string, Place>();
      const known = new Map<string, number>();
      const before = file.prepare("select (select lacks from lacking where number = things.number) as lacks, title from things where number = ? and missing = 'unread'");
      const spoken = file.prepare(`select 1 from units where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
      /** One that still cannot be read whole would be written again at each start. An index of an earlier release has not noted why, nor words that it did not find. */
      const isAsBefore = ({ number, unread, lacks, title, said }: Entry) => {
        const its = unread && before.get(number);
        return !!its && its.lacks === (lacks ?? null) && its.title === (title ?? null) && (!said.length || !!spoken.get(number, number));
      };
      const taken = entries.filter((one) => !isAsBefore(one));
      const anew = new Set(taken.flatMap(({ number }) => before.get(number) ? [number] : []));
      change(file, [...anew].map((number) => ({ number, put: false })), chance);
      for (const number of anew) silent.run(number, number);
      for (const one of taken) {
        again.run(one.number);
        const key = JSON.stringify([one.source, one.place]);
        const its = known.get(key) ?? (conversation.get(one.source, one.place) as { id: number }).id;
        known.set(key, its);
        const same = one.same === undefined ? null : checksum([one.same], 16);
        const isNew = put.run(one.number, id, its, one.id, one.version, Buffer.from(one.sum, 'hex'), one.names?.length ? JSON.stringify(one.names) : null, one.computer, one.at, one.came, one.holds ? JSON.stringify(one.holds) : null, one.given === undefined ? null : Number(one.given), one.title ?? null, one.project ?? null, one.back ? backAsNumber(one.back) : null, same, one.copied ? 1 : null, one.unread ? 'unread' : null).changes;
        if (isNew && one.unread && one.lacks) lacks.run(one.number, one.lacks);
        // The name of a conversation, or of a thing without a word in it, has no writer that anybody can prove.
        const said = one.said.length || one.title === undefined ? one.said : [{ who: 'nobody knows who' as const, text: '' }];
        for (const [n, { who, name, text }] of said.entries()) says.run(one.number * UNITS + n, who, name ?? null, text);
        // One that was read otherwise before may have stood there as a thing, and is a title now.
        for (const thing of anew.has(one.number) ? [one.id, null] : [one.given === undefined ? one.id : null]) touch(touched, { id: its, source: one.source, thing });
        if (same) for (const other of alike.all(same) as Place[]) touch(touched, other);
      }
      for (const { number, why } of left) miss.run(number, id, why);
      listAgain(file, touched, chance);
      file.prepare('update files set upto = max(upto, ?), last = max(last, ?), attempt = ? where id = ?').run(upTo, upTo, JSON.stringify({ after: upTo, most, times: 0 } satisfies Attempt), id);
    }),
    unread: async (area, name, after, most) => on(area, (file) => file.prepare("select number from things where missing = 'unread' and file = (select id from files where name = ?) and number > ? order by number limit ?").all(name, after, most).map((row) => row.number as number)),
    rewind: async (area, name, upTo) => put(area, (file) => { file.prepare('update files set upto = min(upto, ?) where name = ?').run(upTo, name); }),
    numbersIn: async (area, name, most) => on(area, (file) => file.prepare('select number from things where file = (select id from files where name = ?) limit ?').all(name, most).map((row) => row.number as number)),
    remove: async (area, numbers, signs) => {
      for (const other of filesOf(area).forms()) if (other !== form) filesOf(area).remove(other);
      return put(area, (file) => {
        const of = file.prepare(`select conversation as id, source, iif(given is null, things.id, null) as thing, same, ${IS_LISTED} as listed from things join conversations on conversations.id = conversation where number = ?`);
        const alike = file.prepare(ALIKE);
        const touched = new Map<string, Place>();
        const out: number[] = [];
        for (const number of numbers) {
          const its = of.get(number) as (Place & { same: Uint8Array | null; listed: number }) | undefined;
          if (!its) continue;
          touch(touched, its);
          if (its.same) for (const other of alike.all(its.same) as Place[]) touch(touched, other);
          if (its.listed) out.push(number);
        }
        const gone = change(file, out.map((number) => ({ number, put: false })), chance);
        const away = file.prepare('delete from things where number = ?');
        const silent = file.prepare(`delete from units where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
        for (const number of numbers) silent.run(number, number);
        if (numbers.filter((number) => away.run(number).changes).length) file.exec('update state set left = 1');
        listAgain(file, touched, chance);
        const left = file.prepare('delete from conversations where id = ? and not exists (select 1 from things where conversation = conversations.id)');
        for (const { id } of touched.values()) left.run(id);
        const keep = file.prepare('insert into gone (unit, sign) values (?, ?) on conflict (unit) do nothing');
        if (signs === 'kept') for (const { unit, sign } of gone) keep.run(unit, sign.toUpperCase());
      });
    },
    signsOf: async (area, numbers) => on(area, (file) => {
      const of = file.prepare(`select sign from gone where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
      return numbers.flatMap((number) => of.all(number, number).map(({ sign }) => (sign as string).toLowerCase()));
    }),
    letGo: async (area, numbers) => put(area, (file) => {
      const away = file.prepare(`delete from gone where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1}`);
      for (const number of numbers) away.run(number, number);
    }) ?? fits(() => settleJournal(open.get(area)!)),
    upgrade: async (area) => {
      if (!filesOf(area).forms().includes(form)) return;
      fits(() => on(area, () => {}));
      // Left as it was found: the step that needs it opens it again.
      close(area);
    },
    owes: async (area) => on(area, (file) => file.prepare('select left from state').get()!.left) ? Math.ceil(filesOf(area).sizeOf(form) / BYTES_A_MS) : 0,
    anew: async (area) => {
      if (!on(area, (file) => file.prepare('select left from state').get()!.left)) return;
      if (!filesOf(area).hasRoom(form)) return 'full';
      return fits(() => {
        // Each page of the word index is found by the letters with which its first word began, also when that word is gone.
        // Only putting all parts together writes them again, and one part alone is left as it is, so there is always a second.
        on(area, (file) => file.exec(`insert into words (rowid, text, about) values (-1, '${BESIDE}', ''); insert into words (words) values ('optimize'); insert into words (words, rowid, text, about) values ('delete', -1, '${BESIDE}', '')`));
        try {
          open.set(area, filesOf(area).anew(form, open.get(area)!));
          seen.set(area, filesOf(area).standsAs(form));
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
