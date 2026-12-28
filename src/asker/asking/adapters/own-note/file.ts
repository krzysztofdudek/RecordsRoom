import { existsSync, readFileSync } from 'node:fs';
import { leftIn } from '../../../../both/line/offers.ts';
import type { OwnNote } from '../../ports/own-note.ts';

export const ownNoteIn = (folder: string): OwnNote => ({
  read: async () => existsSync(`${folder}/note.json`) ? leftIn(readFileSync(`${folder}/note.json`, 'utf8')) : undefined,
});
