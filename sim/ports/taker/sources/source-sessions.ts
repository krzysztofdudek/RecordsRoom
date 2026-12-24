import { placeOf } from '../../../../src/taker/sources/domain/place.ts';
import type { SourceSessions } from '../../../../src/taker/sources/ports/source-sessions.ts';

/** A file as the disk knows it. The same one may stand under two names. `writes` counts how often it was changed. */
type File = { self: number; bytes: Buffer; changed: string; writes: number };
/**
 * What the agent's program keeps. The names are ways from its folder. A link stands under a name of its own and leads to
 * another. `shut` are the beginnings of ways that may not be opened. Its folder is `there` once it wrote something.
 */
export type Program = { next: number; files: Map<string, File>; links: Map<string, string>; shut: Set<string>; keeps: number; there: boolean };
export const newProgram = (): Program => ({ next: 1, files: new Map(), links: new Map(), shut: new Set(), keeps: 30, there: false });

/** Writes a file anew, or behind what stands there. */
export function writes(program: Program, way: string, bytes: Uint8Array, changed: string, behind = false) {
  const file = program.files.get(way) ?? { self: program.next++, bytes: Buffer.alloc(0), changed, writes: 0 };
  program.files.set(way, file);
  program.there = true;
  Object.assign(file, { bytes: Buffer.concat([...behind ? [file.bytes] : [], bytes]), changed, writes: file.writes + 1 });
}

export const sessionsOf = (program: Program): SourceSessions => {
  const isShut = (way: string) => [...program.shut].some((one) => way.startsWith(one));
  const at = (way: string) => program.files.get(program.links.get(way) ?? way);
  return {
    files: async () => {
      const plain = [...program.files.keys()].filter((way) => ![...program.shut].some((one) => one.endsWith('/') && way.startsWith(one)));
      const links = [...program.links].filter(([, to]) => program.files.has(to) && !plain.includes(to)).map(([way]) => way);
      const files = [...plain, ...links].filter((way) => way.endsWith('.jsonl') && at(way)!.bytes.length).map((way) => {
        const { self, bytes, changed, writes: times } = at(way)!;
        return { path: way, ...placeOf(way.split('/')), size: bytes.length, stamp: `${self} ${bytes.length} ${times}`, changed };
      });
      return { files: files.toSorted((a, b) => a.place.length - b.place.length || (a.path < b.path ? -1 : 1)), shut: [...program.shut].filter((one) => one.endsWith('/')).map((one) => one.slice(0, -1)), missing: !program.there };
    },
    read: async (way, from, most) => {
      const file = at(way);
      return !file || isShut(way) ? 'gone' : Uint8Array.from(file.bytes.subarray(from, from + most));
    },
    keeps: async () => program.keeps,
  };
};
