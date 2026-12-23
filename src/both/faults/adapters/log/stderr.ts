import type { Log } from '../../ports/log.ts';
export const stderrLog: Log = { say: (line, ...numbers) => console.error([line, ...numbers].join(' ')) };
