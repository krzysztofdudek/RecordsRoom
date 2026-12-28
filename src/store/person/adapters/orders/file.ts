import { mkdirSync } from 'node:fs';
import { openToWrite } from '../../../../both/database.ts';
import type { Key, Orders } from '../../ports/orders.ts';

export function ordersIn(folder: string): Orders & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openToWrite(`${folder}/orders.sqlite`);
  file.exec('create table if not exists keys (key text primary key, name text not null, takenback text) strict');
  return {
    keys: async () => (file.prepare('select name, key, takenback from keys order by rowid').all() as { name: string; key: string; takenback: string | null }[])
      .map(({ name, key, takenback }): Key => takenback === null ? { name, key } : { name, key, takenBack: takenback }),
    give: async (name, key) => { file.prepare('insert into keys values (?, ?, null) on conflict (key) do update set name = excluded.name').run(key, name); },
    takeBack: async (name, at) => { file.prepare('update keys set takenback = ? where name = ? and takenback is null').run(at, name); },
    close: () => file.close(),
  };
}
