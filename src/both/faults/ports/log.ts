/** Every line the log can have. A line has numbers and never a word that somebody wrote. */
export const LOG_LINES = ['started', 'a helper ended', 'a call failed'] as const;
export type LogLine = typeof LOG_LINES[number];
export type Log = { say(line: LogLine, ...numbers: number[]): void };
