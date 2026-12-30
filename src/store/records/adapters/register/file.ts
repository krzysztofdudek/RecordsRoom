import { mkdirSync } from 'node:fs';
import { closeDerived, openDerived, together } from '../../../../both/database.ts';
import type { Register } from '../../ports/register.ts';

/** An earlier form had no keys, and `reach` under another name. So nothing is noted there, and it is made again. A later one had no `calls`, and forgets how far it was for the same reason. */
const TABLES = `
  create table if not exists things (sum text primary key, number integer not null) strict, without rowid;
  create table if not exists reach (name text primary key, number integer not null) strict;
  create table if not exists kept (number integer primary key, key text not null, within text, file text not null, came text not null) strict;
  create index if not exists by_key on kept (key, number);
  create index if not exists by_file on kept (file, number);
  create index if not exists by_within on kept (within, number) where within is not null;
  create table if not exists computers (name text primary key, came text not null) strict;
  create table if not exists making (is_so integer primary key) strict;
  insert or ignore into making select 1 where exists (select 1 from kept) and not exists (select 1 from sqlite_master where name = 'calls');
  delete from reach where not exists (select 1 from sqlite_master where name = 'calls');
  create table if not exists calls (sum text not null, number integer not null, primary key (sum, number)) strict, without rowid;
`;

export function registersIn(folder: string): Register & { close(): void } {
  const open = new Map<string, ReturnType<typeof openDerived>>();
  const { begin, end, hold, settle } = together();
  const pathOf = (area: string) => `${folder}/areas/${area}/register.sqlite`;
  const of = (area: string) => {
    let file = open.get(area);
    if (!file) {
      mkdirSync(`${folder}/areas/${area}`, { recursive: true, mode: 0o700 });
      open.set(area, file = openDerived(pathOf(area), TABLES));
    }
    return file;
  };
  return {
    numberOf: async (area, sum) => (of(area).prepare('select number from things where sum = ?').get(sum) as { number: number } | undefined)?.number,
    keyOf: async (area, number) => (of(area).prepare('select key from kept where number = ?').get(number) as { key: string } | undefined)?.key,
    lastOf: async (area, key) => (of(area).prepare('select max(number) as number from kept where key = ?').get(key) as { number: number | null }).number ?? undefined,
    add: async (area, things, pieces = [], isMore = false) => {
      const file = of(area);
      const keep = file.prepare('insert or replace into kept values (?, ?, ?, ?, ?)');
      const saw = file.prepare('insert or replace into computers values (?, ?)');
      const put = file.prepare('insert into things values (?, ?) on conflict (sum) do update set number = max(number, excluded.number)');
      const note = file.prepare('insert into reach values (?, ?) on conflict (name) do update set number = max(number, excluded.number)');
      const call = file.prepare('insert or ignore into calls values (?, ?)');
      begin(file);
      for (const { sum, number, file: name } of things) {
        put.run(sum, number);
        note.run(name, number);
      }
      for (const { number, key, within, file: name, came, computer, calls = [] } of pieces) {
        keep.run(number, key, within ?? null, name, came);
        saw.run(computer, came);
        for (const sum of calls) call.run(sum, number);
      }
      file.exec(isMore ? 'insert or ignore into making values (1)' : 'delete from making');
      end(file);
    },
    hold,
    settle,
    withCalls: async (area, calls) => {
      const found = !calls.length ? [] : of(area).prepare('select distinct number, file from calls join kept using (number) where sum in (select value from json_each(?)) order by number').all(JSON.stringify(calls)) as { number: number; file: string }[];
      return [...Map.groupBy(found, ({ file }) => file)].map(([file, all]) => ({ file, numbers: all.map(({ number }) => number) }));
    },
    highestIn: async (area, name, without) => (of(area).prepare('select coalesce(max(number), 0) as n from kept where file = ? and number not in (select value from json_each(?))').get(name, JSON.stringify(without)) as { n: number }).n,
    remove: async (area, name, gone, upTo) => {
      const file = of(area);
      const numbers = JSON.stringify(gone.map(({ number }) => number));
      begin(file);
      file.prepare('delete from kept where number in (select value from json_each(?))').run(numbers);
      const forget = file.prepare('delete from things where sum = ? and number in (select value from json_each(?))');
      const drop = file.prepare('delete from calls where sum = ? and number in (select value from json_each(?))');
      for (const sum of gone.flatMap(({ sums }) => sums)) {
        forget.run(sum, numbers);
        drop.run(sum, numbers);
      }
      file.prepare('update reach set number = ? where name = ?').run(upTo, name);
      end(file);
    },
    files: async (area) => Object.fromEntries((of(area).prepare('select name, number from reach').all() as { name: string; number: number }[]).map(({ name, number }) => [name, number])),
    isMade: async (area) => !of(area).prepare('select 1 from making').get(),
    clear: async (area, damaged = []) => {
      const file = of(area);
      const drop = file.prepare('delete from kept where file not in (select value from json_each(?))');
      file.exec('begin; insert or ignore into making values (1); delete from things; delete from reach');
      drop.run(JSON.stringify(damaged));
      file.exec('delete from calls where number not in (select number from kept)');
      file.exec('commit');
    },
    close: () => {
      for (const [area, file] of open) closeDerived(file, pathOf(area));
      open.clear();
    },
  };
}
