import type { Log } from '../../../../src/both/faults/ports/log.ts';
/** Keeps every line, so that a world can look for words in the log. */
export const keptLog = (lines: string[]): Log => ({ say: (line, ...numbers) => { lines.push([line, ...numbers].join(' ')); } });
