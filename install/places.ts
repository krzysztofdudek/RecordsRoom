// Where everything of this computer lies, and how all of it gets into one folder and back. The programs name the same folders in `src/both/places.ts`.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';

const home = homedir();
export const ALL = join(home, '.oma/records-room');
export const PROGRAM = join(ALL, 'program');
export const DATA = join(ALL, 'data');
export const CACHE = join(ALL, 'cache');
const CONFIG = join(ALL, 'config');
/** Where releases before this one laid theirs. */
export const OLD = join(home, '.local/share/records-room');
export const OLD_PROGRAM = join(home, '.local/lib/records-room');
/** As the person reads it. */
export const shown = (path: string) => path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;

const isFolder = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
const isThere = (path: string) => lstatSync(path, { throwIfNoEntry: false }) !== undefined;
/** As long as this holds the programs read and write in the old folder. */
export const isOld = () => !existsSync(DATA) && isFolder(OLD);
export const areBoth = () => existsSync(DATA) && isFolder(OLD);
export const own = () => isOld() ? OLD : DATA;
export const address = () => isOld() ? join(OLD, 'archive/address.txt') : join(CONFIG, 'address.txt');
const NAMES = join(CONFIG, 'archive.txt');
const named = () => existsSync(NAMES) ? readFileSync(NAMES, 'utf8').trim() : '';
/** The folder of the archive when it lies elsewhere, by the setting or as a link. */
export function elsewhere() {
  const archive = join(own(), 'archive');
  return !isOld() && named() || (lstatSync(archive, { throwIfNoEntry: false })?.isSymbolicLink() ? resolve(own(), readlinkSync(archive)) : '');
}

/** Where it really is, also when the end of the way is not there. */
function real(path: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return join(real(dirname(path)), basename(path));
  }
}
/** Which of these folders holds the archive that is said to lie elsewhere, or nothing. */
export function around(folders: string[]) {
  const outside = elsewhere();
  return outside ? folders.find((folder) => `${real(outside)}${sep}`.startsWith(`${real(folder)}${sep}`)) : undefined;
}

/** Each setting, where it lay among the rest, and its name now. */
const SETTINGS = [['archive/address.txt', 'address.txt'], ['archive/copies.txt', 'copies.txt'], ['older-floor.txt', 'older-floor.txt'], ['archive/model.txt', 'model.txt'], ['tools', 'tools']] as const;
const gone = (path: string) => rmSync(path, { recursive: true, force: true });
function copied(from: string, to: string) {
  gone(to);
  if (existsSync(from)) cpSync(from, to, { recursive: true, dereference: true });
}
/** The copies may lie in the folder that is about to have another name. */
function follow(path: string, from: string, to: string) {
  const said = existsSync(path) ? readFileSync(path, 'utf8') : '';
  if (said.startsWith(`${from}/`)) writeFileSync(path, `${to}${said.slice(from.length)}`);
}
/** What takes the place of the old folder. It lies beside it before the folder goes, and the taker puts it there when we are killed between. */
const FILE = `${OLD}.new`;
const layFile = () => writeFileSync(FILE, `Everything of Records Room now lies in ${shown(ALL)}.\n`, { mode: 0o600 });

/** On two disks it would have to be copied, and that is never done. */
export const isOneDisk = () => lstatSync(OLD).dev === statSync(ALL).dev;

/** Nothing of it runs meanwhile. Until the one rename nobody reads what is written here. */
export function gather() {
  mkdirSync(CONFIG, { recursive: true, mode: 0o700 });
  gone(NAMES);
  for (const [from, to] of SETTINGS) copied(join(OLD, from), join(CONFIG, to));
  follow(join(CONFIG, 'copies.txt'), OLD, DATA);
  layFile();
  try {
    renameSync(OLD, DATA);
  } catch (error) {
    gone(FILE);
    throw error;
  }
  renameSync(FILE, OLD);
}

/** Why the old places cannot have it again, or nothing. They know no setting that names the archive, and what belongs beside it is put into it. */
export function holdsBack() {
  const there = named();
  if (!there) return undefined;
  if (isThere(join(DATA, 'archive'))) return `${shown(NAMES)} names ${there}, and ${shown(join(DATA, 'archive'))} is there too. Only one of them can be the archive.`;
  return existsSync(join(there, 'key.pem')) ? undefined : `the archive is not in ${there}, which ${shown(NAMES)} names. Connect the disk first.`;
}

/** Everything goes back to where it was, with the settings as they are now. */
export function takeBack() {
  if (areBoth()) throw new Error(`${OLD} is not ours to replace`);
  if (named()) symlinkSync(named(), join(DATA, 'archive'));
  for (const [from, to] of SETTINGS) if (isFolder(join(DATA, from, '..'))) copied(join(CONFIG, to), join(DATA, from));
  follow(join(DATA, 'archive/copies.txt'), DATA, OLD);
  // An index that stands still would keep what is deleted meanwhile. It goes first, so that whoever is killed here leaves none.
  gone(CACHE);
  if (isThere(OLD)) renameSync(OLD, FILE);
  else layFile();
  renameSync(DATA, OLD);
  gone(FILE);
  for (const name of [NAMES, ...SETTINGS.map(([, to]) => join(CONFIG, to))]) gone(name);
}

/** What is needed only until everything has shown that it works in its new place. */
export function tidy() {
  if (existsSync(FILE) && !isThere(OLD)) renameSync(FILE, OLD);
  for (const [from] of SETTINGS) gone(join(DATA, from));
}

/** What a folder takes on the disk, a file with two names once. */
export function sizeOf(folder: string) {
  const seen = new Set<number>();
  let size = 0;
  for (const one of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    const its = lstatSync(join(one.parentPath, one.name));
    if (!seen.has(its.ino)) size += its.blocks * 512;
    seen.add(its.ino);
  }
  return size;
}
