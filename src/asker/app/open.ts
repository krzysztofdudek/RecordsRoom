import { order, type Given } from '../asking/offers.ts';

/** What `records open`, with what stands behind it, and `records passphrase` do for the person. `at` makes of a file, as somebody typed it, the whole way to it. */
export const makeOpen = ({ at, ...ports }: Parameters<typeof order>[0] & { at(file: string): string }) => (word: Parameters<typeof order>[1], { file, ...given }: Given = {}) => order(ports, word, { ...given, ...file === undefined ? {} : { file: at(file) } });
