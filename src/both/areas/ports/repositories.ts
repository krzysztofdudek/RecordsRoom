import type { Found, Repository } from '../domain/repository.ts';
export type { Found, Repository };
/** In which repository of Git a folder lies, and in a worktree where it stands in the one that this was made from. It only reads, and nobody is asked anything for it. */
export type Repositories = { of(folder: string): Promise<Found> };
