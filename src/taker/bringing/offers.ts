export { sumOf, waitsOf, type Copy } from './domain/copy.ts';
export type { Note } from './ports/note.ts';
export type { Waiting } from './ports/waiting.ts';
export { bring, triesFrom } from './use-cases/bring.ts';
export { look, type Look } from './use-cases/look.ts';
export { lookAtT3, tellFolder, type LookAtT3 } from './use-cases/look-at-t3.ts';
export { roomFor, type Shelf } from './use-cases/make-room.ts';
export { areaFor, eitherOf, findFolders, type Seen } from './use-cases/whose-is-it.ts';
