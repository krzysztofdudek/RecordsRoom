import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { isDamage, openToWrite, settleJournal, writeAnew } from '../../../../both/database.ts';

/**
 * Which words a text becomes and how they stand in the tables. Whoever changes that, or what a line is found by, raises it.
 * Then every index is made again under a new name, and the one before is still asked with the words of today, so whoever
 * changes the words has to keep a way to ask it. In form 1 nobody noted what an agent's program calls a conversation of T3.
 */
export const FORM = 2;
const NAME = /^index(?:\.(\d+))?\.sqlite$/;
export const nameOf = (form: number) => form === 1 ? 'index.sqlite' : `index.${form}.sqlite`;

export const openFile = openToWrite;
export type File = ReturnType<typeof openFile>;
/** The index files of one area, by their form. */
export type IndexFiles = {
  forms(): number[];
  open(form: number): File;
  close(file: File): void;
  /** Its bytes on the disk, with its journal. */
  sizeOf(form: number): number;
  /** By which the file in this place is known, or nothing when none is there. Somebody may have taken it away while it was open. */
  standsAs(form: number): string | undefined;
  /** Whether a second one fits beside it, with a journal that holds all of it again and what the parts of its word index take until they are one. */
  hasRoom(form: number): boolean;
  /** The same rows in a file that holds nothing else. */
  anew(form: number, file: File): File;
  remove(form: number): void;
  /** Whoever finds a file damaged leaves word for the one who writes it. */
  report(form: number): void;
  isReported(form: number): boolean;
};

export function filesIn(folder: string): IndexFiles {
  const pathOf = (form: number) => `${folder}/${nameOf(form)}`;
  return {
    forms: () => existsSync(folder) ? readdirSync(folder).flatMap((name) => { const found = NAME.exec(name); return found ? [Number(found[1] ?? 1)] : []; }).toSorted((a, b) => a - b) : [],
    open: (form) => {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      return openFile(pathOf(form));
    },
    close: (file) => file.close(),
    sizeOf: (form) => ['', '-wal'].reduce((so, more) => so + (statSync(`${pathOf(form)}${more}`, { throwIfNoEntry: false })?.size ?? 0), 0),
    standsAs: (form) => { const its = statSync(pathOf(form), { throwIfNoEntry: false }); return its && `${its.dev} ${its.ino}`; },
    hasRoom: (form) => { const { bavail, bsize } = statfsSync(folder); return bavail * bsize > 3 * statSync(pathOf(form)).size; },
    anew: (form, file) => writeAnew(file, pathOf(form)),
    remove: (form) => { for (const more of ['', '-wal', '-shm', '.new', '.damaged']) rmSync(`${pathOf(form)}${more}`, { force: true }); },
    report: (form) => writeFileSync(`${pathOf(form)}.damaged`, ''),
    isReported: (form) => existsSync(`${pathOf(form)}.damaged`),
  };
}

/** Brings one index into its new place, whole, with what stands in its journal. One that is damaged, or lies on another disk, goes: it is made again. */
function moved(path: string, to: string) {
  try {
    const file = openToWrite(path);
    try {
      settleJournal(file);
    } finally {
      file.close();
    }
    renameSync(path, to);
  } catch (error) {
    if (!isDamage(error) && (error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
  }
}

/**
 * Before the writer opens an index: `indexes` holds one folder for each area, and until this computer was brought over they
 * lay among the records in `archive`. None stays there, for no deletion would reach it any more, and none of an area that has no records.
 */
export function gatherIndexes(archive: string, indexes: string, areas: readonly string[]) {
  mkdirSync(indexes, { recursive: true, mode: 0o700 });
  for (const area of existsSync(`${archive}/areas`) ? readdirSync(`${archive}/areas`) : []) {
    const from = `${archive}/areas/${area}`;
    const names = readdirSync(from).filter((name) => name.startsWith('index.'));
    for (const name of names.filter((name) => NAME.test(name))) {
      const to = `${indexes}/${area}`;
      if (existsSync(`${to}/${name}`) || names.includes(`${name}.damaged`)) continue;
      mkdirSync(to, { recursive: true, mode: 0o700 });
      moved(`${from}/${name}`, `${to}/${name}`);
    }
    for (const name of names) rmSync(`${from}/${name}`, { force: true });
  }
  for (const area of readdirSync(indexes)) if (!areas.includes(area)) rmSync(`${indexes}/${area}`, { recursive: true });
}
