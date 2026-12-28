import type { OwnNote } from '../../../../src/asker/asking/ports/own-note.ts';
import { leftIn } from '../../../../src/both/line/offers.ts';
/** The one file of the taker, as text. */
export const ownNoteOn = (file: { text?: string }): OwnNote => ({ read: async () => file.text === undefined ? undefined : leftIn(file.text) });
