import { mkdirSync } from 'node:fs';
import { closeDerived, openDerived, together } from '../../../../both/database.ts';
import type { Places, Stands } from '../../ports/places.ts';

/** `number` is that of the first thing that came to this area. An earlier form of these tables had one area for each place, under other names. */
const TABLES = 'create table if not exists stands (sum text not null, area text not null, computer text not null, number integer not null, primary key (sum, area)) strict, without rowid; create table if not exists complete (area text primary key, number integer not null) strict';

export function placesIn(folder: string): Places & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = `${folder}/places.sqlite`;
  const file = openDerived(path, TABLES);
  const { begin, end, hold, settle } = together();
  return {
    of: async (sum) => (file.prepare('select area, computer from stands where sum = ? order by number').all(sum) as Stands[]).map(({ area, computer }) => ({ area, computer })),
    add: async (area, places, folder = area) => {
      const put = file.prepare('insert or ignore into stands values (?, ?, ?, ?)');
      const note = file.prepare('insert into complete values (?, ?) on conflict (area) do update set number = max(number, excluded.number)');
      begin(file);
      for (const { sum, computer, number } of places) {
        put.run(sum, area, computer, number);
        note.run(folder, number);
      }
      end(file);
    },
    hold,
    settle,
    upTo: async (folder) => (file.prepare('select coalesce(max(number), 0) as n from complete where area = ?').get(folder) as { n: number }).n,
    close: () => closeDerived(file, path),
  };
}
