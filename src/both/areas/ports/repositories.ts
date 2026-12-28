import type { Found, Root } from '../domain/repository.ts';
export type { Found, Root };
/** In which repositories of Git a folder lies, and in a worktree where it stands in the one that this was made from. It only reads, and nobody is asked anything for it. */
export type Repositories = { of(folder: string): Promise<Found> };
