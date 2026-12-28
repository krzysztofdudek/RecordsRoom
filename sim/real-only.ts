import { openFile, type File, type IndexFiles } from '../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../src/store/search/adapters/index/words.ts';
import { wordsInto } from '../src/store/search/adapters/index-writing/words.ts';

/** One index in memory for each form, as long as the program runs. */
function filesInMemory(): IndexFiles {
  const open = new Map<number, File>();
  const reported = new Set<number>();
  return {
    forms: () => [...open.keys()].toSorted((a, b) => a - b),
    open: (form) => {
      const file = open.get(form) ?? openFile(':memory:');
      open.set(form, file);
      return file;
    },
    close: () => {},
    hasRoom: () => true,
    anew: (_, file) => file,
    remove: (form) => {
      open.get(form)?.close();
      open.delete(form);
      reported.delete(form);
    },
    report: (form) => { reported.add(form); },
    isReported: (form) => reported.has(form),
  };
}

export const ALWAYS_REAL = { indexFiles: filesInMemory, index: wordsIn, indexWriting: wordsInto };
