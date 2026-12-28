import { mkdirSync } from 'node:fs';
import { openToWrite } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Reported } from '../../../../both/line/offers.ts';
import type { Computers } from '../../ports/computers.ts';

export function computersIn(folder: string): Computers & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openToWrite(`${folder}/state.sqlite`);
  file.exec('create table if not exists computers (name text primary key, said text not null) strict');
  return {
    all: async () => Object.fromEntries((file.prepare('select name, said from computers').all() as { name: string; said: string }[]).map(({ name, said }) => [name, { areas: {}, ...fieldsOf(fromJson(said)) } as Reported])),
    note: async (computer, said) => { file.prepare('insert into computers values (?, ?) on conflict (name) do update set said = excluded.said').run(computer, JSON.stringify(said)); },
    close: () => file.close(),
  };
}
