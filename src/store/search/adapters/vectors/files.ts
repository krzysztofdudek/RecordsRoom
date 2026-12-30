import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isDamage, isFull, openToRead, openToWrite, writeAnew } from '../../../../both/database.ts';
import { bitsFrom, bytesOf, distances, likeness, MODEL, numbersOf, reachOf, REST, type Mark } from '../../domain/meaning.ts';
import type { Range, Vectors, Waits } from '../../ports/vectors.ts';

type File = ReturnType<typeof openToWrite>;
/** Whoever changes what is counted of a thing, or how it stands here, raises it. Then every week is held against the index once more. */
export const FORM = 1;
const NAME = /^(\d{4}-\d\d-\d\d)\.sqlite$/;
/** So many are compared in full, once one bit of each number has said which are the nearest. */
const IN_FULL = 1000;
/** `row` is empty for a text that the model cannot take, and none for one that waits. `text` is none in a place that only words find. */
const TABLES = `
  create table if not exists about (model text not null, form integer not null, remains integer not null) strict;
  create table if not exists texts (id integer primary key, sum text not null unique, since text not null, row blob) strict;
  create table if not exists bits (text integer primary key, bits blob not null) strict;
  create table if not exists places (place integer not null, part integer not null, text integer, primary key (place, part)) strict, without rowid;
  create index if not exists by_text on places (text);
  create index if not exists waiting on texts (id) where row is null;
`;
const ONE = "from places join texts on id = text where length(row) > 0";
const markIn = (file: File): Mark => { const { n, so } = file.prepare(`select count(*) as n, coalesce(sum(place % ${REST}), 0) as so from places where part = 0`).get() as { n: number; so: number }; return { places: n, sum: so }; };

/** `folder` is that of the area. `copied` gives the file of this name in the last copy, when there is one. */
export function vectorsIn(folder: string, copied: (name: string) => string | undefined = () => undefined): Vectors {
  const own = `${folder}/vectors`;
  const pathOf = (week: string) => `${own}/${week}.sqlite`;
  const weeks = () => existsSync(own) ? readdirSync(own).flatMap((name) => NAME.exec(name)?.[1] ?? []).toSorted().toReversed() : [];
  /** What this program knows of a file, for nobody else puts places there. `waits` holds until nothing was found to wait, and `remains`: something was taken out, and the file was not written anew since. */
  const known = new Map<string, { mark: Mark; waits: boolean; remains: boolean }>();
  const seenIn = (file: File) => ({ mark: markIn(file), waits: true, remains: file.prepare('select 1 from about where remains = 1').get() !== undefined });
  const report = (week: string) => writeFileSync(`${pathOf(week)}.damaged`, '');
  const isReported = (week: string) => existsSync(`${pathOf(week)}.damaged`);
  const drop = (week: string) => {
    known.delete(week);
    for (const more of ['', '-wal', '-shm', '.damaged']) rmSync(`${pathOf(week)}${more}`, { force: true });
  };
  /** Those that came back from the copy, for that one may be damaged too. */
  const cameBack = new Set<string>();
  const sound = (week: string) => {
    mkdirSync(own, { recursive: true, mode: 0o700 });
    const file = openToWrite(pathOf(week));
    file.exec(TABLES);
    const about = file.prepare('select model, form from about').get() as { model: string; form: number } | undefined;
    if (about && about.form === FORM && about.model === MODEL.sum) return file;
    file.exec(`begin; ${about?.form === FORM ? '' : 'delete from places; delete from texts;'} delete from bits; update texts set row = null; delete from about`);
    file.prepare('insert into about values (?, ?, 0)').run(MODEL.sum, FORM);
    file.exec('commit');
    return file;
  };
  /** Closed after each call, so that one that rests has no journal and the copy of the night links it. */
  const on = <T>(week: string, work: (file: File) => T): T => {
    let file: File | undefined;
    try {
      file = known.has(week) ? openToWrite(pathOf(week)) : sound(week);
      if (!known.has(week)) known.set(week, seenIn(file));
      return work(file);
    } catch (error) {
      known.delete(week);
      if (isDamage(error)) report(week);
      throw error;
    } finally {
      if (file?.isOpen) file.close();
    }
  };
  const fits = (work: () => void) => {
    try {
      work();
    } catch (error) {
      if (!isFull(error)) throw error;
      return 'full' as const;
    }
  };
  const whole = (file: File, work: () => void) => {
    file.exec('begin immediate');
    try {
      work();
      file.exec('commit');
    } finally {
      if (file.isTransaction) file.exec('rollback');
    }
  };
  /** Whoever only asks makes no file, and leaves word of one that is damaged. `isAlone`: this program is the one that writes them, so nothing changes meanwhile and no journal has to lie beside it. */
  const looked = <T>(week: string, work: (file: File) => T, isAlone = false): T | undefined => {
    if (!existsSync(pathOf(week))) return undefined;
    let file: File | undefined;
    try {
      file = (isAlone ? openToRead : openToWrite)(pathOf(week));
      if (!file.prepare("select 1 from sqlite_master where name = 'waiting'").get() || !file.prepare('select 1 from about where model = ? and form = ?').get(MODEL.sum, FORM)) return undefined;
      return work(file);
    } catch (error) {
      if (!isDamage(error)) throw error;
      report(week);
      return undefined;
    } finally {
      file?.close();
    }
  };
  /** Another one writes the files, so what a reader keeps of a week holds only while the file and its journal stay as they were. */
  const stateOf = (week: string) => ['', '-wal'].map((more) => { const one = statSync(`${pathOf(week)}${more}`, { throwIfNoEntry: false }); return one ? `${one.ino} ${one.size} ${one.mtimeMs}` : ''; }).join();
  const kept = new Map<string, { state: string; mark?: Mark; lies?: ReturnType<typeof bitsOf> }>();
  /** The state is taken before the file is read, so a change meanwhile is seen at the next question. */
  const keptOf = (week: string) => {
    const state = stateOf(week);
    let its = kept.get(week);
    if (its?.state !== state) kept.set(week, its = { state });
    return its;
  };
  /** All that `nearest` compares of a week: the bits of its texts, and between which places they stand. */
  const bitsOf = (file: File) => {
    const { ids, bits } = file.prepare("select group_concat(text) as ids, group_concat(hex(bits), '') as bits from (select text, bits from bits order by text)").get() as { ids: string | null; bits: string | null };
    const { least, most } = file.prepare('select (select min(place) from places) as least, (select max(place) from places) as most').get() as { least: number | null; most: number | null };
    return { ids: (ids ?? '').split(',').filter(Boolean).map(Number), bits: Buffer.from(bits ?? '', 'hex'), least, most };
  };
  /** The nearest texts of a week, by what is asked for of its places. */
  const lying = (week: string, { first, last, among }: Range) => {
    if (!existsSync(pathOf(week))) return undefined;
    const known = keptOf(week);
    const covers = ({ least, most }: ReturnType<typeof bitsOf>) => !among && (least === null || first <= least && last >= most!);
    return known.lies && covers(known.lies) ? known.lies : looked(week, (file) => {
      const all = known.lies ??= bitsOf(file);
      if (covers(all)) return all;
      const some = new Set((file.prepare('select place, text from places where place between ? and ? and text is not null').all(first, last) as { place: number; text: number }[]).flatMap(({ place, text }) => !among || among.has(place) ? [text] : []));
      const of = all.ids.flatMap((id, at) => some.has(id) ? [at] : []);
      return { ids: of.map((at) => all.ids[at]!), bits: Buffer.concat(of.map((at) => all.bits.subarray(at * 128, (at + 1) * 128))) };
    });
  };

  return {
    mend: async () => {
      for (const week of weeks().filter(isReported)) {
        drop(week);
        const before = cameBack.has(week) ? undefined : copied(`${week}.sqlite`);
        cameBack.add(week);
        if (before !== undefined) copyFileSync(before, pathOf(week));
      }
    },
    marks: async () => Object.fromEntries(weeks().flatMap((week) => {
      let mark = known.get(week)?.mark;
      if (!mark) {
        const its = keptOf(week);
        mark = its.mark ??= looked(week, markIn);
      }
      return mark?.places ? [[week, mark]] : [];
    })),
    placesOf: async (week) => looked(week, (file) => file.prepare('select place from places where part = 0 order by place').all().map(({ place }) => place as number)) ?? [],
    put: async (week, gone, fresh, now) => fits(() => {
      on(week, (file) => {
        const has = file.prepare('select id from texts where sum = ?');
        const add = file.prepare('insert into texts (sum, since, row) values (?, ?, null) returning id');
        const texts = new Map<string, number>();
        const missing = new Set<string>();
        for (const sum of fresh.flatMap(({ sums }) => sums)) {
          const id = (has.get(sum) as { id: number } | undefined)?.id;
          if (id === undefined) missing.add(sum);
          else texts.set(sum, id);
        }
        const elsewhere = new Map<string, Uint8Array>();
        for (const other of missing.size ? weeks().filter((one) => one !== week) : []) looked(other, (one) => {
          const find = one.prepare('select row from texts where sum = ? and row is not null');
          for (const sum of missing) {
            const row = elsewhere.has(sum) ? undefined : find.get(sum) as { row: Uint8Array } | undefined;
            if (row) elsewhere.set(sum, row.row);
          }
        }, true);
        whole(file, () => {
          const out = file.prepare('delete from places where place = ? returning text');
          const left = [...new Set(gone.flatMap((place) => out.all(place).flatMap(({ text }) => text === null ? [] : [text as number])))];
          const put = file.prepare('insert into places values (?, ?, ?) on conflict do nothing');
          const row = file.prepare('update texts set row = ? where id = ?');
          const bit = file.prepare('insert into bits values (?, ?)');
          for (const sum of missing) {
            const { id } = add.get(sum, now) as { id: number };
            texts.set(sum, id);
            const its = elsewhere.get(sum);
            if (its) row.run(its, id);
            const numbers = its && numbersOf(its);
            if (numbers) bit.run(id, bitsFrom(numbers));
          }
          for (const { place, sums } of fresh) for (const [part, sum] of (sums.length ? sums : [undefined]).entries()) put.run(place, part, sum === undefined ? null : texts.get(sum)!);
          const nobodys = file.prepare('delete from texts where id = ? and not exists (select 1 from places where text = texts.id)');
          const blank = file.prepare('delete from bits where text = ? and not exists (select 1 from texts where id = bits.text)');
          for (const id of left) if (nobodys.run(id).changes) blank.run(id);
          if (left.length) file.exec('update about set remains = 1');
        });
        known.set(week, seenIn(file));
      });
    }),
    anew: async () => fits(() => {
      for (const week of weeks()) {
        const { mark, remains } = known.get(week) ?? on(week, () => known.get(week)!);
        if (!remains) continue;
        if (!mark.places) {
          drop(week);
          continue;
        }
        const file = openToWrite(pathOf(week));
        try {
          const anew = writeAnew(file, pathOf(week));
          anew.exec('update about set remains = 0');
          anew.close();
          known.get(week)!.remains = false;
        } finally {
          if (file.isOpen) file.close();
        }
      }
    }),
    waiting: async (most) => {
      const all: Waits[] = [];
      const seen = new Set<string>();
      for (const week of weeks()) {
        if (all.length >= most) break;
        if (known.get(week)?.waits === false) continue;
        const its = on(week, (file) => file.prepare('select max(place) as place, part, sum from places join texts on id = text where row is null group by id order by place desc limit ?').all(most) as Waits[]);
        if (!its.length) known.get(week)!.waits = false;
        for (const one of its) if (!seen.has(one.sum)) {
          seen.add(one.sum);
          all.push({ ...one });
        }
      }
      return all.slice(0, most);
    },
    waits: async () => weeks().reduce((so, week) => so + (looked(week, (file) => (file.prepare('select count(*) as n from texts where row is null').get() as { n: number }).n) ?? 0), 0),
    keep: async (rows) => fits(() => {
      for (const week of weeks()) {
        const its = known.get(week)?.waits === false ? [] : looked(week, (file) => {
          const waits = file.prepare('select id from texts where sum = ? and row is null');
          return rows.flatMap(({ sum, numbers }) => { const one = waits.get(sum) as { id: number } | undefined; return one ? [{ id: one.id, numbers }] : []; });
        }, true) ?? [];
        if (its.length) on(week, (file) => whole(file, () => {
          for (const { id, numbers } of its) {
            file.prepare('update texts set row = ? where id = ?').run(numbers ? bytesOf(numbers) : new Uint8Array(), id);
            if (numbers) file.prepare('insert or replace into bits values (?, ?)').run(id, bitsFrom(numbers));
          }
        }));
      }
    }),
    waitsBefore: async (place, since) => {
      for (const week of weeks()) {
        const found = looked(week, (file) => (file.prepare('select max(place) as place from places join texts on id = text where row is null and since < ? and place < ?').get(since, place) as { place: number | null }).place);
        if (found) return found;
      }
      return undefined;
    },
    countedAfter: async (place) => {
      const all = weeks().flatMap((week) => looked(week, (file) => {
        // Over this join `min` and `max` read every place, and this stops at the first.
        const one = (way: 'asc' | 'desc') => (file.prepare(`select place ${ONE} and place > ? order by place ${way} limit 1`).get(place) as { place: number } | undefined)?.place;
        const first = one('asc');
        return first === undefined ? [] : [{ first, last: one('desc')! }];
      }) ?? []);
      return all.length ? { first: all.at(-1)!.first, last: all[0]!.last } : undefined;
    },
    nearest: async (question, range, most) => {
      const asked = bitsFrom(question);
      const there = weeks();
      for (const week of kept.keys()) if (!there.includes(week)) kept.delete(week);
      const all = there.flatMap((week) => {
        const its = lying(week, range);
        return its?.ids.length ? [{ week, ids: its.ids, far: distances(asked, its.bits) }] : [];
      });
      const reach = reachOf(all.map(({ far }) => far), IN_FULL);
      const found = all.flatMap(({ week, ids, far }) => looked(week, (file) => {
        const row = file.prepare('select sum, row from texts where id = ?');
        const where = file.prepare('select place, part from places where text = ? and place between ? and ? order by place desc');
        return ids.flatMap((id, at) => {
          if (reach >= 0 && far[at]! > reach) return [];
          const one = row.get(id) as { sum: string; row: Uint8Array } | undefined;
          const numbers = one && numbersOf(one.row);
          const its = (where.all(id, range.first, range.last) as { place: number; part: number }[]).find(({ place }) => !range.among || range.among.has(place));
          return numbers && its ? [{ sum: one.sum, like: likeness(question, numbers), place: its.place, part: its.part }] : [];
        });
      }) ?? []);
      const latest = new Map<string, typeof found[number]>();
      for (const one of found) if (!(latest.get(one.sum)?.place! > one.place)) latest.set(one.sum, one);
      if (weeks().some(isReported)) return 'failed';
      return [...latest.values()].toSorted((a, b) => b.like - a.like || b.place - a.place).slice(0, most).map(({ place, part }) => ({ place, part }));
    },
  };
}
