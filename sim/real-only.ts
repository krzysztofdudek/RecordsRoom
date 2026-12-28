import { openFile, type File, type IndexFiles } from '../src/store/search/adapters/index/files.ts';
import { wordsIn } from '../src/store/search/adapters/index/words.ts';
import { wordsInto } from '../src/store/search/adapters/index-writing/words.ts';

/** One index in memory for each form, as long as the program runs. */
function filesInMemory(): IndexFiles & { age(): void } {
  const open = new Map<number, File>();
  const reported = new Set<number>();
  /** Each file by its number, for another one under the same name is another one. */
  const of = new Map<File, number>();
  return {
    forms: () => [...open.keys()].toSorted((a, b) => a - b),
    open: (form) => {
      const file = open.get(form) ?? openFile(':memory:');
      open.set(form, file);
      if (!of.has(file)) of.set(file, of.size + 1);
      return file;
    },
    close: () => {},
    sizeOf: (form) => { const { n } = open.get(form)!.prepare('select page_count * page_size as n from pragma_page_count, pragma_page_size').get() as { n: number }; return n; },
    standsAs: (form) => { const file = open.get(form); return file && `${of.get(file)}`; },
    hasRoom: () => true,
    anew: (_, file) => file,
    remove: (form) => {
      open.get(form)?.close();
      open.delete(form);
      reported.delete(form);
    },
    report: (form) => { reported.add(form); },
    isReported: (form) => reported.has(form),
    /** The release before made them. */
    age: () => { for (const [form, file] of [...open]) { open.delete(form); open.set(form - 1, file); } },
  };
}

export const ALWAYS_REAL = { indexFiles: filesInMemory, index: wordsIn, indexWriting: wordsInto };
