import type { ListsAsked } from '../../both/line/offers.ts';
import { olderLists } from '../asking/offers.ts';

/** What `records older lists` does for an agent, and `records open older lists` for the person. `at` makes of a folder, as somebody typed it, the whole way to it. */
export const makeOlderLists = ({ at, ...ports }: Parameters<typeof olderLists>[0] & { at(folder: string): string }) => (asked: ListsAsked) => olderLists(ports, { ...asked, folder: at(asked.folder) });
