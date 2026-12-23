import type { Cards } from '../domain/card.ts';
export type CardFiles = { read(): Promise<Cards> };
