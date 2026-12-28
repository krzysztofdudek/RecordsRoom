import { order } from '../asking/offers.ts';

/** What `records open` and `records passphrase` do for the person. */
export const makeOpen = (ports: Parameters<typeof order>[0]) => (word: Parameters<typeof order>[1]) => order(ports, word);
