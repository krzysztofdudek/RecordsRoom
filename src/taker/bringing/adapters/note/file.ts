import { closeSync, fstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { noteBefore } from '../../../../both/line/offers.ts';
import type { Note } from '../../ports/note.ts';

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';
/** A full disk, and a quota that is used up. */
const NO_ROOM = ['ENOSPC', 'EDQUOT'];

function written(path: string, flags: string, write: (file: number) => void) {
  const file = openSync(path, flags, 0o600);
  try {
    write(file);
  } finally {
    closeSync(file);
  }
}

/** Written beside and then renamed, so whoever reads it never sees half of one, unless the disk is full. */
export const noteIn = (folder: string): Note => {
  const path = `${folder}/note.json`;
  return {
    read: async () => {
      try {
        return noteBefore(readFileSync(path, 'utf8'));
      } catch (error) {
        if (codeOf(error) !== 'ENOENT') throw error;
        return undefined;
      }
    },
    write: async (note) => {
      const text = Buffer.from(JSON.stringify(note));
      const half = `${path}.new`;
      try {
        written(half, 'w', (file) => writeFileSync(file, text));
        renameSync(half, path);
        return;
      } catch (error) {
        if (!NO_ROOM.includes(codeOf(error))) throw error;
        rmSync(half, { force: true });
      }
      try {
        // Blanks over the rest of a longer one, in one go: it is whole again at once, unless it outgrew its block on a full disk.
        written(path, 'r+', (file) => writeSync(file, Buffer.concat([text, Buffer.alloc(Math.max(0, fstatSync(file).size - text.length), ' ')]), 0));
      } catch (error) {
        if (![...NO_ROOM, 'ENOENT'].includes(codeOf(error))) throw error;
      }
    },
  };
};
