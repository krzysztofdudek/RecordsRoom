import { mkdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { openToWrite } from '../../../../both/database.ts';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import type { Collection, Filed } from '../../domain/files.ts';
import type { CollectionList } from '../../ports/collection-list.ts';

export function collectionsIn(folder: string): CollectionList & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openToWrite(`${folder}/collections.sqlite`);
  file.exec(`create table if not exists collections (id text not null, area text not null, said text not null, primary key (id, area)) strict;
    create table if not exists files (id text not null, area text not null, path text not null, said text not null, text blob, primary key (id, area, path)) strict`);
  const asked = <T>(said: unknown) => fieldsOf(fromJson(String(said))) as T;
  return {
    all: async () => file.prepare('select said from collections order by rowid').all().map(({ said }) => asked<Collection>(said)),
    save: async (one) => { file.prepare('insert into collections values (?, ?, ?) on conflict (id, area) do update set said = excluded.said').run(one.id, one.area, JSON.stringify(one)); },
    files: async ({ id, area }) => file.prepare('select said from files where id = ? and area = ? order by path').all(id, area).map(({ said }) => asked<Filed>(said)),
    note: async ({ id, area }, noted, text) => {
      file.prepare('insert into files values (?, ?, ?, ?, ?) on conflict (id, area, path) do update set said = excluded.said, text = coalesce(excluded.text, files.text)')
        .run(id, area, noted.path, JSON.stringify(noted), text === undefined ? null : gzipSync(text));
    },
    text: async ({ id, area }, path) => {
      const held = file.prepare('select text from files where id = ? and area = ? and path = ?').get(id, area, path)?.text;
      return held instanceof Uint8Array ? gunzipSync(held).toString('utf8') : undefined;
    },
    forget: async ({ id, area }, path) => { file.prepare('delete from files where id = ? and area = ? and path = ?').run(id, area, path); },
    close: () => file.close(),
  };
}
