import type { Found } from '../domain/repository.ts';
export type { Found };
/** In which repository of Git a folder lies. It only reads, and nobody is asked anything for it. */
export type Repositories = { of(folder: string): Promise<Found> };
