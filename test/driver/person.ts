import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** The person has chosen a passphrase for this archive, which nobody knows. Until then it takes nothing in and answers nobody. */
export function hasChosen(archive: string) {
  mkdirSync(archive, { recursive: true });
  const orders = new DatabaseSync(`${archive}/orders.sqlite`);
  orders.exec(`create table if not exists passphrase (one integer primary key check (one = 1), cost text not null, salt blob not null, sum blob not null, at text not null, anew integer not null) strict;
    insert into passphrase values (1, '131072 8 1', zeroblob(16), zeroblob(32), '2026-12-01T08:00:00.000Z', 0)`);
  orders.close();
}
