/** Every line the log can have. A line has numbers and never a word that somebody wrote. */
/** What the writer was at. */
const AT = ['start', 'look', 'heard', 'order', 'take', 'part', 'tidy', 'copy', 'index', 'means', 'meaning', 'numbers'] as const;
export const LOG_LINES = ['started', 'a helper ended', 'a call failed', 'the key of the store is gone', 'the archive has not answered yet and is still asked, after seconds', ...AT.map((at) => `the writer was silent and was ended at ${at}, after seconds` as const)] as const;
export type LogLine = typeof LOG_LINES[number];
export type Log = { say(line: LogLine, ...numbers: number[]): void };
