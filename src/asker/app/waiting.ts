import { waiting } from '../asking/offers.ts';

/** What `records open waiting` does for the person, with what they type behind it. */
export const makeWaiting = (ports: Parameters<typeof waiting>[0]) => (number?: string, word?: string) => waiting(ports, number, word);
