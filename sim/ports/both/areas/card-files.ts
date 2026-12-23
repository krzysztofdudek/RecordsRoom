import { cardsFrom } from '../../../../src/both/areas/domain/card.ts';
import type { CardFiles } from '../../../../src/both/areas/ports/card-files.ts';
/** The files of the cards folder by name. `undefined` is a torn one. */
export const cardsOf = (files: Record<string, unknown>, here: string): CardFiles => ({ read: async () => cardsFrom(Object.fromEntries(Object.entries(files).filter(([name]) => name.endsWith('.json'))), here) });
