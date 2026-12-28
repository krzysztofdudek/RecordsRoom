import { collections, openCollections } from '../asking/offers.ts';

export const makeCollections = (ports: Parameters<typeof collections>[0]) => (asked: Parameters<typeof collections>[1]) => collections(ports, asked);
export const makeOpenCollections = (ports: Parameters<typeof openCollections>[0]) => (name?: string) => openCollections(ports, name);
