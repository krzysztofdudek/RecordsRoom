import { closeSync, openSync, readSync } from 'node:fs';

/** So many bytes of this file at most, from there on, or nothing when it is not there. */
export function bytesAt(path: string, from: number, most: number): Uint8Array | undefined {
  let file: number;
  try {
    file = openSync(path, 'r');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
  try {
    const room = Buffer.alloc(most);
    let size = 0;
    for (let more = 1; more && size < most; size += more) more = readSync(file, room, size, most - size, from + size);
    return room.subarray(0, size);
  } finally {
    closeSync(file);
  }
}
