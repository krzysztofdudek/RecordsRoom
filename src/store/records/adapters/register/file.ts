import { mkdirSync } from 'node:fs';
import { openDerived } from '../../../../both/database.ts';
import type { Register } from '../../ports/register.ts';

const TABLES = 'create table if not exists things (sum text primary key, number integer not null) strict, without rowid; create table if not exists files (name text primary key, number integer not null) strict';

export function registersIn(folder: string): Register & { close(): void } {
  const open = new Map<string, ReturnType<typeof openDerived>>();
  const of = (area: string) => {
    let file = open.get(area);
    if (!file) {
      mkdirSync(`${folder}/areas/${area}`, { recursive: true, mode: 0o700 });
      open.set(area, file = openDerived(`${folder}/areas/${area}/register.sqlite`, TABLES));
    }
    return file;
  };
  return {
    numberOf: async (area, sum) => (of(area).prepare('select number from things where sum = ?').get(sum) as { number: number } | undefined)?.number,
    add: async (area, things) => {
      const file = of(area);
      const put = file.prepare('insert into things values (?, ?) on conflict (sum) do update set number = max(number, excluded.number)');
      const note = file.prepare('insert into files values (?, ?) on conflict (name) do update set number = max(number, excluded.number)');
      file.exec('begin');
      for (const { sum, number, file: name } of things) {
        put.run(sum, number);
        note.run(name, number);
      }
      file.exec('commit');
    },
    files: async (area) => Object.fromEntries((of(area).prepare('select name, number from files').all() as { name: string; number: number }[]).map(({ name, number }) => [name, number])),
    clear: async (area) => of(area).exec('begin; delete from things; delete from files; commit'),
    close: () => {
      for (const file of open.values()) file.close();
      open.clear();
    },
  };
}
