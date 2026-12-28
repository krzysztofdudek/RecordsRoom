export { isSame, type Compared } from './domain/differs.ts';
export type { Days, Written } from './domain/listed.ts';
export type { OlderLists, Sorting } from './ports/older-lists.ts';
export { compareLists } from './use-cases/compare-lists.ts';
export { writeLists } from './use-cases/write-lists.ts';
export { comparedLines, notWritten, writtenLines } from './wording/lists.ts';
