import { mkdirSync } from 'node:fs';
import { openDerived } from '../../../../both/database.ts';
import type { Places } from '../../ports/places.ts';

const TABLES = 'create table if not exists places (sum text primary key, area text not null, computer text not null) strict, without rowid; create table if not exists upto (area text primary key, number integer not null) strict';

export function placesIn(folder: string): Places & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openDerived(`${folder}/places.sqlite`, TABLES);
  return {
    of: async (sum) => {
      const row = file.prepare('select area, computer from places where sum = ?').get(sum) as { area: string; computer: string } | undefined;
      return row && { area: row.area, computer: row.computer };
    },
    add: async (area, places) => {
      const put = file.prepare('insert or ignore into places values (?, ?, ?)');
      const note = file.prepare('insert into upto values (?, ?) on conflict (area) do update set number = max(number, excluded.number)');
      file.exec('begin');
      for (const { sum, computer, number } of places) {
        put.run(sum, area, computer);
        note.run(area, number);
      }
      file.exec('commit');
    },
    upTo: async (area) => (file.prepare('select coalesce(max(number), 0) as n from upto where area = ?').get(area) as { n: number }).n,
    close: () => file.close(),
  };
}
