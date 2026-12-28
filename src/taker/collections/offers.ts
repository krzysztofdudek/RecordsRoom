export { sumOfText, WORKSPACE, type Collection, type Filed } from './domain/files.ts';
export type { CollectionList } from './ports/collection-list.ts';
export type { Listed, SourceFolders } from './ports/source-folders.ts';
export { add, listed, rename, rest, type Adding } from './use-cases/change.ts';
export { isDue, scan, send, sendAgain, type MayLie } from './use-cases/look.ts';
