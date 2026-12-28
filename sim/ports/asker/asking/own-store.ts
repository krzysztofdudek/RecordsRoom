import { joinedAs, joinedIn } from '../../../../src/both/line/offers.ts';
import type { OwnStore } from '../../../../src/asker/asking/ports/own-store.ts';
/** The one file, as text, and the folder that a setting names for the archive while its disk is away. */
export type StoreFile = { text?: string; away?: string };
export const ownStoreOn = (file: StoreFile): OwnStore => ({
  read: async () => file.text === undefined ? undefined : joinedIn(file.text),
  gone: async () => file.text === undefined || 'on' in joinedIn(file.text) ? undefined : file.away,
  join: async (to) => { file.text = joinedAs(to); },
});
