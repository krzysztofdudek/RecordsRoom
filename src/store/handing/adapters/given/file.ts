import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { areaOf, signOf, type MayRead } from '../../../../both/areas/offers.ts';
import { openKept } from '../../../../both/database.ts';
import { fromJson } from '../../../../both/json.ts';
import { mondayOf, type Rest } from '../../domain/rest.ts';
import type { Given } from '../../ports/given.ts';

const TABLES = `
  create table if not exists given (conversation text not null, key text not null, at text not null, primary key (key, conversation)) strict, without rowid;
  create table if not exists rests (key text primary key, rest text not null) strict, without rowid;
`;
const FILE = /^(\d{4}-\d\d-\d\d)\.sqlite$/;

/** A file for each week, beside the records of the area. `archive` is the whole of it. */
export function givenIn(archive: string): Given & { close(): void } {
  const open = new Map<string, ReturnType<typeof openKept>>();
  const folderOf = (leave: MayRead) => `${archive}/areas/${signOf(areaOf(leave))}/given`;
  const fileOf = (path: string) => {
    const file = open.get(path) ?? openKept(path, TABLES);
    open.set(path, file);
    return file;
  };
  /** The newest week first. */
  const inAll = <T>(leave: MayRead, one: (file: ReturnType<typeof fileOf>) => T | undefined) => {
    const folder = folderOf(leave);
    for (const name of existsSync(folder) ? readdirSync(folder).filter((name) => FILE.test(name)).toSorted().toReversed() : []) {
      const found = one(fileOf(`${folder}/${name}`));
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return {
    note: async (leave, at, { to, keys, next }) => {
      const folder = folderOf(leave);
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const file = fileOf(`${folder}/${mondayOf(at)}.sqlite`);
      const put = file.prepare('insert into given values (?, ?, ?) on conflict (key, conversation) do update set at = excluded.at');
      file.exec('begin');
      try {
        for (const conversation of to) for (const key of keys) put.run(conversation, key, at);
        if (next) file.prepare('insert into rests values (?, ?)').run(next.key, JSON.stringify(next.rest));
        file.exec('commit');
      } finally {
        if (file.isTransaction) file.exec('rollback');
      }
    },
    goesOn: async (leave, key) => inAll(leave, (file) => {
      const found = file.prepare('select rest from rests where key = ?').get(key) as { rest: string } | undefined;
      return found && fromJson(found.rest) as Rest;
    }),
    has: async (leave, key, conversation) => inAll(leave, (file) => file.prepare('select 1 from given where key = ? and conversation = ?').get(key, conversation)) !== undefined,
    close: () => {
      for (const file of open.values()) file.close();
      open.clear();
    },
  };
}
