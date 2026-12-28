import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hasChosen } from './person.ts';

const ALL = '.oma/records-room';
export const CARDS = '.oma/areas';
export const CONFIG = `${ALL}/config`;
/** The key of a computer, the store it belongs to, its note and what waits. */
export const OWN = `${ALL}/data`;
/** Where earlier releases kept it, and where it stays until somebody brings that computer over. */
export const OLD = '.local/share/records-room';
export const ownOf = (home: string) => join(home, existsSync(join(home, OLD)) && !existsSync(join(home, OWN)) ? OLD : OWN);
export const archiveIn = (home: string) => join(ownOf(home), 'archive');
/** The home in which this archive lies, in the one place as in the other. */
export const homeOf = (archive: string) => resolve(archive, '../../../..');
/** The folders of the indexes, one for each area of this archive. */
export const indexesOf = (archive: string) => archive.endsWith(`${OLD}/archive`) ? join(archive, 'areas') : join(homeOf(archive), ALL, 'cache/index');

/** A computer has this name and these cards, by their area. */
export function named(home: string, name: string, cards: Record<string, object>) {
  mkdirSync(join(home, CARDS), { recursive: true });
  writeFileSync(join(home, CARDS, 'This computer.txt'), `${name}\n`);
  for (const [area, card] of Object.entries(cards)) writeFileSync(join(home, CARDS, `${area}.json`), JSON.stringify({ area: 1, name: area, ...card }));
}
/** The archive of somebody who has chosen a passphrase, with nothing in it yet. */
export function newArchive(home: string, name: string, cards: Record<string, object>) {
  named(home, name, cards);
  hasChosen(archiveIn(home));
  return archiveIn(home);
}
