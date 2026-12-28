import { collections } from '../asking/offers.ts';

export const makeCollections = (ports: Parameters<typeof collections>[0]) => (asked: Parameters<typeof collections>[1]) => collections(ports, asked);
