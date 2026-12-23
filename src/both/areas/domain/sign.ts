import { createHash } from 'node:crypto';
/** The folder of an area is called by this sign. So no name on a card leads out of the archive's folder, and a list of running programs shows the sign and not the name. Whoever guesses the name can still tell it by its sign. */
export const signOf = (area: string) => createHash('sha256').update(area).digest('hex').slice(0, 12);
export const isSign = (name: string) => /^[\da-f]{12}$/.test(name);
