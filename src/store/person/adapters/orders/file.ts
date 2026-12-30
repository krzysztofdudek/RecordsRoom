import { mkdirSync } from 'node:fs';
import type { Right } from '../../../../both/areas/offers.ts';
import { fromJson } from '../../../../both/json.ts';
import { openToWrite } from '../../../../both/database.ts';
import { meansFrom, thereFrom, type Areas, type Means } from '../../../../both/line/offers.ts';
import type { Key, Orders } from '../../ports/orders.ts';

export function ordersIn(folder: string): Orders & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openToWrite(`${folder}/orders.sqlite`);
  file.exec('create table if not exists keys (key text primary key, name text not null, takenback text) strict; create table if not exists rights (one integer primary key check (one = 1), rights text not null) strict; create table if not exists areas (computer text not null, id text not null, area text, primary key (computer, id)) strict; create table if not exists meaning (one integer primary key check (one = 1), means text not null) strict; create table if not exists there (one integer primary key check (one = 1), there text not null) strict');
  return {
    keys: async () => (file.prepare('select name, key, takenback from keys order by rowid').all() as { name: string; key: string; takenback: string | null }[])
      .map(({ name, key, takenback }): Key => takenback === null ? { name, key } : { name, key, takenBack: takenback }),
    give: async (name, key) => { file.prepare('insert into keys values (?, ?, null) on conflict (key) do update set name = excluded.name').run(key, name); },
    takeBack: async (name, at) => { file.prepare('update keys set takenback = ? where name = ? and takenback is null').run(at, name); },
    rights: async () => {
      const row = file.prepare('select rights from rights').get() as { rights: string } | undefined;
      if (!row) return undefined;
      const kept = fromJson(row.rights);
      // Nothing would mean the first day, on which all counts.
      return Array.isArray(kept) ? kept as Right[] : [];
    },
    keepRights: async (rights) => { file.prepare('insert into rights values (1, ?) on conflict (one) do update set rights = excluded.rights').run(JSON.stringify(rights)); },
    areas: async () => {
      const all: Record<string, Areas> = {};
      for (const { computer, id, area } of file.prepare('select computer, id, area from areas order by rowid').all() as { computer: string; id: string; area: string | null }[]) (all[computer] ??= {})[id] = area;
      return all;
    },
    keepAreas: async (computer, areas) => {
      file.exec('begin immediate');
      try {
        for (const [id, area] of Object.entries(areas)) file.prepare('insert into areas values (?, ?, ?) on conflict (computer, id) do update set area = excluded.area').run(computer, id, area);
        file.exec('commit');
      } catch (error) {
        file.exec('rollback');
        throw error;
      }
    },
    means: async (): Promise<Means> => {
      const row = file.prepare('select means from meaning').get() as { means: string } | undefined;
      // What cannot be read may have said that nothing is to be fetched.
      return row ? meansFrom(fromJson(row.means)) ?? 'off' : 'on';
    },
    keepMeans: async (means) => { file.prepare('insert into meaning values (1, ?) on conflict (one) do update set means = excluded.means').run(JSON.stringify(means)); },
    there: async () => {
      const row = file.prepare('select there from there').get() as { there: string } | undefined;
      return row && thereFrom(fromJson(row.there));
    },
    keepThere: async (there) => {
      if (there) file.prepare('insert into there values (1, ?) on conflict (one) do update set there = excluded.there').run(JSON.stringify(there));
      else file.exec('delete from there');
    },
    close: () => file.close(),
  };
}
