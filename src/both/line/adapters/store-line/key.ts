import { closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Chance } from '../../../time/offers.ts';
import { keyFrom } from '../../domain/certificate.ts';
import { joinedIn } from '../../offers.ts';

const flushed = (path: string, flags: string, text = '') => {
  const file = openSync(path, flags, 0o600);
  try {
    if (text) writeFileSync(file, text);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
};

/** What this file holds, made when there is none. One that is there is never replaced, and nobody sees half of one. */
function madeOnce(folder: string, name: string, make: () => string) {
  const path = `${folder}/${name}`;
  if (!existsSync(path)) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const half = `${path}.${process.pid}`;
    rmSync(half, { force: true });
    flushed(half, 'wx', make());
    try {
      linkSync(half, path);
    } catch (error) {
      // Another program of this computer was faster, and its file counts.
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    rmSync(half);
    flushed(folder, 'r');
  }
  return readFileSync(path, 'utf8');
}

/** The key of this end of the line. The others know this end by it. */
export const keyIn = (folder: string, chance: Chance) => madeOnce(folder, 'key.pem', () => keyFrom(chance.bytes(32)));

/** The certificate of the store by which a taker and `records` know it. That of another archive stays. */
export const storeIn = (folder: string, certificate: string) => madeOnce(folder, 'store.pem', () => certificate);

/**
 * Whether there was an archive here and its key is not: its disk is away, and a key made anew would lock out every computer that
 * knows this store. `own` holds the certificate of the store of this computer, and `named`: a setting names the folder of the archive.
 */
export function isKeyGone(archive: string, own: string, named: boolean) {
  if (existsSync(`${archive}/key.pem`)) return false;
  const its = `${own}/store.pem`;
  const hadOne = existsSync(its) && !('on' in joinedIn(readFileSync(its, 'utf8')));
  return named || hadOne || ['writer.sqlite', 'areas'].some((name) => existsSync(`${archive}/${name}`));
}
