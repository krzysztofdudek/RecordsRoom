import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Chance } from '../../../time/offers.ts';
import { keyFrom } from '../../domain/certificate.ts';

const flushed = (path: string, flags: string, text = '') => {
  const file = openSync(path, flags, 0o600);
  try {
    if (text) writeFileSync(file, text);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
};

/** The key of this end of the line, made when there is none. One that is there is never replaced, for the others know this end by it. */
export function keyIn(folder: string, chance: Chance) {
  const path = `${folder}/key.pem`;
  if (!existsSync(path)) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const half = `${path}.${process.pid}`;
    rmSync(half, { force: true });
    flushed(half, 'wx', keyFrom(chance.bytes(32)));
    try {
      linkSync(half, path);
    } catch (error) {
      // Another program of this computer was faster, and its key counts.
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    rmSync(half);
    flushed(folder, 'r');
  }
  return readFileSync(path, 'utf8');
}
