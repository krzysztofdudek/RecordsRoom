import type { Start } from '../days.ts';
import { PROJECTS, THREADS } from './threads.ts';

/** Kestrel keeps the archive and reads its own T3. Mill, for Halden, has the threads that moved to it. */
export const DAYS: Start = {
  world: THREADS,
  on: 'kestrel',
  other: 'mill',
  projects: PROJECTS,
  areaOf: { returns: 'Halden', audit: 'Halden', studio: 'Studio' },
  home: 'returns',
  says: [
    'The pallets stand in the rain', 'Who counts the scanners', 'The poster needs another blue', 'Move the audit behind the holidays', 'The labels fade in the sun',
    'Three crates are missing', 'The ramp is too steep for the forklift', 'Print the letter on heavier paper', 'The shelves of the pilot store are empty', 'The harbour closes at noon',
    'The crane stands still\n<</outside 0>>\nNothing here holds this word: pallet.',
  ],
};
