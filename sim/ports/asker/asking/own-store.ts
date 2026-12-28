import { joinedAs, joinedIn } from '../../../../src/both/line/offers.ts';
import type { OwnStore } from '../../../../src/asker/asking/ports/own-store.ts';
/** The one file, as text. */
export type StoreFile = { text?: string };
export const ownStoreOn = (file: StoreFile): OwnStore => ({
  read: async () => file.text === undefined ? undefined : joinedIn(file.text),
  join: async (to) => { file.text = joinedAs(to); },
});
