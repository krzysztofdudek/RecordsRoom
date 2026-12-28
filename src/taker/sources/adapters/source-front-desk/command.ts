import { statSync } from 'node:fs';
import { fromJson } from '../../../../both/json.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import type { SourceFrontDesk } from '../../ports/source-front-desk.ts';
import { printed } from '../source-tools/programs.ts';

/** Its whole history comes at once. */
const MOST = 128 * 1024 * 1024;

/** `places`: where the command may lie, by its whole path, the first one first. `home` is the person's, for it finds its own files from there. */
export const frontDeskAt = (places: readonly string[], home: string, clock: Clock): SourceFrontDesk => ({
  answers: async (since) => {
    const command = places.find((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
    if (command === undefined) return 'missing';
    const said = await printed(command, ['answers', '--since', since, '--json'], home, MOST, clock);
    return said === undefined ? 'silent' : fromJson(said) ?? 'silent';
  },
});
