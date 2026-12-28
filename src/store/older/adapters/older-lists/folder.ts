import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readSync, realpathSync, renameSync, rmSync, statfsSync, writeSync } from 'node:fs';
import type { OlderLists, Sorting, Summed } from '../../ports/older-lists.ts';

const STEP = 256 * 1024;
/** While all of them are read at once, each needs little. */
const SMALL = 16 * 1024;
/** With the number of the program, for one whose store was killed may still write there when the next one begins. */
const HALF = `.${process.pid}.part`;

/** One letter for each byte: such texts take one byte of memory for each, and compare as their bytes do. */
const toBytes = (line: string) => /[^\0-\x7f]/.test(line) ? Buffer.from(line).toString('latin1') : line;
const fromBytes = (line: string) => /[\x80-\xff]/.test(line) ? Buffer.from(line, 'latin1').toString() : line;

function* linesOf(path: string, step: number): Generator<string> {
  const file = openSync(path, 'r');
  try {
    const room = Buffer.allocUnsafe(step);
    let left = '';
    for (let size = readSync(file, room); size; size = readSync(file, room)) {
      const lines = (left + room.toString('latin1', 0, size)).split('\n');
      left = lines.pop()!;
      yield* lines;
    }
    if (left) yield left;
  } finally {
    closeSync(file);
  }
}

/** It ends early once `isShort`, which is asked before each step. */
function writeAll(path: string, lines: Iterable<string>, isShort: () => boolean): Summed {
  const its = createHash('sha256');
  const file = openSync(path, 'w', 0o600);
  let count = 0;
  try {
    let held: string[] = [];
    let size = 0;
    const settle = () => {
      const bytes = Buffer.from(held.join(''), 'latin1');
      its.update(bytes);
      for (let at = 0; at < bytes.length;) at += writeSync(file, bytes, at);
      held = [];
      size = 0;
    };
    for (const line of lines) {
      held.push(line, '\n');
      size += line.length;
      count += 1;
      if (size >= STEP) {
        if (isShort()) break;
        settle();
      }
    }
    if (!isShort()) settle();
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  return { lines: count, sum: `sha256:${its.digest('hex')}` };
}

/** The lowest line of all of them, again and again. */
function* merged(all: Iterator<string>[]): Generator<string> {
  type Head = { line: string; from: Iterator<string> };
  const heap: Head[] = [];
  const sink = (at: number) => {
    const mine = heap[at]!;
    for (;;) {
      const [left, right] = [2 * at + 1, 2 * at + 2];
      const low = right < heap.length && heap[right]!.line < heap[left]!.line ? right : left;
      if (low >= heap.length || mine.line <= heap[low]!.line) break;
      heap[at] = heap[low]!;
      at = low;
    }
    heap[at] = mine;
  };
  for (const from of all) {
    const { value, done } = from.next();
    if (!done) heap.push({ line: value, from });
  }
  for (let at = heap.length >> 1; at >= 0; at--) if (heap[at]) sink(at);
  while (heap.length) {
    const top = heap[0]!;
    yield top.line;
    const { value, done } = top.from.next();
    if (done) {
      const last = heap.pop()!;
      if (!heap.length) return;
      heap[0] = last;
    } else top.line = value;
    sink(0);
  }
}

/** `floor`: so many bytes stay free on that disk. `room`: so many letters are sorted at once in the memory. */
export function listsIn(folder: string, floor: number, room = 8 * 1024 * 1024): OlderLists {
  let runs = 0;
  let isFull = false;
  const waiting = new Set<string>();
  const halves = () => existsSync(folder) ? readdirSync(folder).filter((name) => /^(sorting\.\d+|[a-z]+\.tsv)\.\d+\.part$/.test(name)) : [];
  const drop = () => {
    for (const name of halves()) rmSync(`${folder}/${name}`, { force: true });
    waiting.clear();
  };
  const isShort = () => {
    if (isFull) return true;
    const { bavail, bsize } = statfsSync(folder);
    return isFull = bavail * bsize <= floor;
  };
  /** Names that were given are on the disk behind this. */
  const settled = () => {
    const at = openSync(folder, 'r');
    try {
      fsyncSync(at);
    } finally {
      closeSync(at);
    }
  };
  const give = (name: string) => renameSync(`${folder}/${name}${HALF}`, `${folder}/${name}`);
  return {
    place: () => existsSync(folder) ? realpathSync(folder) : undefined,
    begin: () => {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      drop();
    },
    sorting: (): Sorting => {
      const files: string[] = [];
      let held: string[] = [];
      let size = 0;
      const aside = () => {
        const path = `${folder}/sorting.${runs++}${HALF}`;
        writeAll(path, held.sort(), isShort);
        files.push(path);
        held = [];
        size = 0;
      };
      return {
        put: (line) => {
          const bytes = toBytes(line);
          held.push(bytes);
          size += bytes.length;
          if (size >= room) aside();
        },
        all: function* () {
          try {
            for (const line of merged([...files.map((path) => linesOf(path, SMALL)), held.sort()[Symbol.iterator]()])) yield fromBytes(line);
          } finally {
            for (const path of files) rmSync(path, { force: true });
          }
        },
      };
    },
    write: (name, lines) => {
      const bytes = function* () { for (const line of lines) yield toBytes(line); };
      waiting.add(name);
      return writeAll(`${folder}/${name}${HALF}`, bytes(), isShort);
    },
    settle: (last) => {
      if (last) {
        rmSync(`${folder}/${last}`, { force: true });
        settled();
      }
      for (const name of waiting) if (name !== last) give(name);
      settled();
      if (last && waiting.has(last)) {
        give(last);
        settled();
      }
      waiting.clear();
    },
    isShort: () => isFull,
    drop,
    read: (name) => {
      const path = `${folder}/${name}`;
      if (!existsSync(path)) return undefined;
      return { *[Symbol.iterator]() { for (const line of linesOf(path, STEP)) yield fromBytes(line); } };
    },
    summed: (name) => {
      const path = `${folder}/${name}`;
      if (!existsSync(path)) return undefined;
      const its = createHash('sha256');
      const file = openSync(path, 'r');
      try {
        const room = Buffer.allocUnsafe(STEP);
        let lines = 0;
        for (let size = readSync(file, room); size; size = readSync(file, room)) {
          const bytes = room.subarray(0, size);
          its.update(bytes);
          for (let at = bytes.indexOf(10); at >= 0; at = bytes.indexOf(10, at + 1)) lines += 1;
        }
        return { lines, sum: `sha256:${its.digest('hex')}` };
      } finally {
        closeSync(file);
      }
    },
  };
}
