/** Every line the log can have. A line has numbers and never a word that somebody wrote. */
export type LogLine = 'started' | 'a helper ended' | 'a call failed';
export type Log = { say(line: LogLine, ...numbers: number[]): void };
