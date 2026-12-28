import { mkdirSync } from 'node:fs';
import { openDerived } from '../../../../both/database.ts';
import type { Places, Stands } from '../../ports/places.ts';

/** `number` is that of the first thing that came to this area. An earlier form of these tables had one area for each place, under other names. */
const TABLES = 'create table if not exists stands (sum text not null, area text not null, computer text not null, number integer not null, primary key (sum, area)) strict, without rowid; create table if not exists complete (area text primary key, number integer not null) strict';

export function placesIn(folder: string): Places & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openDerived(`${folder}/places.sqlite`, TABLES);
  return {
    of: async (sum) => (file.prepare('select area, computer from stands where sum = ? order by number').all(sum) as Stands[]).map(({ area, computer }) => ({ area, computer })),
    add: async (area, places) => {
      const put = file.prepare('insert or ignore into stands values (?, ?, ?, ?)');
      const note = file.prepare('insert into complete values (?, ?) on conflict (area) do update set number = max(number, excluded.number)');
      file.exec('begin');
      for (const { sum, computer, number } of places) {
        put.run(sum, area, computer, number);
        note.run(area, number);
      }
      file.exec('commit');
    },
    upTo: async (area) => (file.prepare('select coalesce(max(number), 0) as n from complete where area = ?').get(area) as { n: number }).n,
    close: () => file.close(),
  };
}
