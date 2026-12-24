import { noteBefore } from '../../../../src/both/line/offers.ts';
import type { Note } from '../../../../src/taker/bringing/ports/note.ts';
/** The one file, as text. A disk that is `full` has room for no second one. */
export type NoteFile = { text?: string; full?: boolean };
export const noteOn = (file: NoteFile): Note => ({
  read: async () => file.text === undefined ? undefined : noteBefore(file.text),
  write: async (note) => { if (!file.full || file.text !== undefined) file.text = JSON.stringify(note); },
});
