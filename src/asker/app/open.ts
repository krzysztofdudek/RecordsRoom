import { order } from '../asking/offers.ts';

/** What `records open`, with what stands behind it, and `records passphrase` do for the person. */
export const makeOpen = (ports: Parameters<typeof order>[0]) => (word: Parameters<typeof order>[1], copy?: string) => order(ports, word, copy);
