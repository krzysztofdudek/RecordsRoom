/** Where a sentence ends: at its sign, with what closes it, or at the end of a line. */
const BETWEEN = /(?<=[.!?\u2026\u3002\uff01\uff1f]["')\]\u201d\u2019]{0,3})\s+|(?<=[\u3002\uff01\uff1f])|\n+/u;
const ASKS = /[?\uff1f]["')\]\u201d\u2019]*$/u;

export const sentencesOf = (text: string): string[] => text.split(BETWEEN).map((one) => one.trim()).filter(Boolean);
export const isQuestion = (sentence: string) => ASKS.test(sentence);

/** Each two neighbouring ones, and a single one alone. */
export const pairsOf = (all: string[]): string[][] => all.length < 2 ? [all] : all.slice(1).map((one, at) => [all[at]!, one]);
