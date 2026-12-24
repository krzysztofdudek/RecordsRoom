import { open, readdir, readFile, stat } from 'node:fs/promises';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { placeOf } from '../../domain/place.ts';
import type { SessionFile, SourceSessions } from '../../ports/source-sessions.ts';

/** What Claude Code does when nobody told it otherwise. */
const KEEPS = 30;
const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** On Linux a name may be any bytes, and as a text it would not lead back to its file. So a path is kept with one sign for each byte. */
const pathOf = (bytes: Buffer) => bytes.toString('latin1');
const bytesOf = (path: string) => Buffer.from(path, 'latin1');
const textOf = (path: string) => bytesOf(path).toString('utf8');

/** Nothing stands there. A link that leads round in a circle leads nowhere either. */
const NOWHERE = ['ENOENT', 'ENOTDIR', 'ELOOP'];
/** What this gives, `gone` when nothing is there, or `shut` when the disk gives another reason. */
async function tried<T>(does: () => Promise<T>) {
  try {
    return await does();
  } catch (error) {
    const code = codeOf(error);
    if (!code) throw error;
    return NOWHERE.includes(code) ? 'gone' : 'shut';
  }
}

/** `folder` holds the conversations, and `settings` is the file in which the person says how long they are kept. */
export function sessionsIn(folder: string, settings: string): SourceSessions {
  let room = Buffer.alloc(0);
  return {
    files: async () => {
      const files: SessionFile[] = [];
      const seen = new Set<string>();
      const shut: string[] = [];
      let missing = false;
      const look = async (way: string[], linked: boolean): Promise<string[][]> => {
        const path = [pathOf(Buffer.from(folder)), ...way].join('/');
        const facts = await tried(() => stat(bytesOf(path), { bigint: true }));
        if (typeof facts === 'string') {
          if (facts === 'shut') shut.push(path);
          else if (!way.length) missing = true;
          return [];
        }
        const self = `${facts.dev}:${facts.ino}`;
        // A link may lead to what stands in the list already, or back to where it came from.
        if ((linked || facts.isDirectory()) && seen.has(self)) return [];
        seen.add(self);
        if (facts.isFile() && path.endsWith('.jsonl') && facts.size) files.push({ path, ...placeOf(way.map(textOf)), size: Number(facts.size), stamp: `${self} ${facts.size} ${facts.mtimeNs}`, changed: new Date(Number(facts.mtimeMs)).toISOString() });
        if (!facts.isDirectory()) {
          missing ||= !way.length;
          return [];
        }
        const inside = await tried(() => readdir(bytesOf(path), { withFileTypes: true, encoding: 'buffer' }));
        if (typeof inside === 'string') {
          if (inside === 'shut') shut.push(path);
          return [];
        }
        const links: string[][] = [];
        for (const one of inside) {
          const name = pathOf(one.name);
          if (one.isSymbolicLink()) links.push([...way, name]);
          else if (one.isDirectory() || name.endsWith('.jsonl')) links.push(...await look([...way, name], false));
        }
        return links;
      };
      for (const links = await look([], false); links.length;) links.push(...await look(links.shift()!, true));
      return { files: files.toSorted((a, b) => a.place.length - b.place.length || (a.path < b.path ? -1 : 1)), shut, missing };
    },
    read: async (path, from, most) => {
      const got = await tried(async () => {
        const file = await open(bytesOf(path), 'r');
        try {
          if (room.length < most) room = Buffer.alloc(most);
          let size = 0;
          for (let read = 1; read && size < most; size += read) read = (await file.read(room, size, most - size, from + size)).bytesRead;
          return room.subarray(0, size);
        } finally {
          await file.close();
        }
      });
      return typeof got === 'string' ? 'gone' : got;
    },
    keeps: async () => {
      const said = await tried(() => readFile(settings, 'utf8'));
      const { cleanupPeriodDays: days } = fieldsOf(fromJson(said));
      return typeof days === 'number' && days > 0 ? days : KEEPS;
    },
  };
}
