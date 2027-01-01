import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Where everything of this computer lies. `own` holds its key, the store it belongs to, the taker's note and what waits, and
 * `index` one folder for each area. `isOld`: this computer was not brought over yet, so all of it lies as an earlier release
 * laid it. `named`: a setting names the folder of the archive, and nobody may make that one.
 */
export type Places = { isOld: boolean; own: string; archive: string; named: boolean; index: string; address: string; copies: string; olderFloor: string; pictures: string; tools: string; frontDesk: readonly string[]; cards: readonly [string, string] };

/** Whether pictures that agents looked at are made smaller: only when that file says `smaller`. It deletes their originals, so no file and any other word keep them. */
export function smallerPictures(path: string) {
  const found = path ? statSync(path, { throwIfNoEntry: false }) : undefined;
  return found?.isFile() === true && readFileSync(path, 'utf8').trim() === 'smaller';
}

/** For an archive that is set up for the first time, and for no other. What the person wrote there before stays. */
export function beginSmaller(path: string) {
  if (!path || existsSync(path)) return;
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, 'smaller\n', { mode: 0o600, flag: 'wx' });
}

/** A file stands in the place of the folder once that was brought over. */
const isFolder = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
const oldOf = (home: string) => `${home}/.local/share/records-room`;

/** `home` is the person's. The programs of the installer have to name the same folders. */
export function placesOf(home: string): Places {
  const [all, old] = [`${home}/.oma/records-room`, oldOf(home)];
  const cards = [`${home}/.oma/areas`, `${home}/.config/areas`] as const;
  // The command of Front Desk, which is not ours.
  const frontDesk = [`${home}/.local/bin/front-desk`, `${home}/.oma/bin/front-desk`];
  if (!existsSync(`${all}/data`) && isFolder(old)) {
    const archive = `${old}/archive`;
    return { isOld: true, own: old, archive, named: false, index: `${archive}/areas`, address: `${archive}/address.txt`, copies: `${archive}/copies.txt`, olderFloor: `${old}/older-floor.txt`, pictures: '', tools: `${old}/tools`, frontDesk, cards };
  }
  const [config, data] = [`${all}/config`, `${all}/data`];
  const elsewhere = existsSync(`${config}/archive.txt`) ? readFileSync(`${config}/archive.txt`, 'utf8').trim() : '';
  return { isOld: false, own: data, archive: elsewhere || `${data}/archive`, named: elsewhere !== '', index: `${all}/cache/index`, address: `${config}/address.txt`, copies: `${config}/copies.txt`, olderFloor: `${config}/older-floor.txt`, pictures: `${config}/pictures.txt`, tools: `${config}/tools`, frontDesk, cards };
}

/** The installer lays a file beside the old folder before it brings that over, and this one puts it into the place when the installer was stopped between. An earlier release would else begin a new archive there. */
export function closeOld(home: string) {
  const old = oldOf(home);
  if (existsSync(`${old}.new`) && !existsSync(old) && !placesOf(home).isOld) renameSync(`${old}.new`, old);
}
