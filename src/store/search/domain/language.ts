import { LANGUAGES } from './languages.ts';

/**
 * What the search knows of a language. Each list is a text, with a space between two words. Whoever changes `everywhere`,
 * `whole` or `endings` changes what stands in the index, and raises FORM in adapters/index/files.ts. The rest works in a
 * question alone.
 */
export type Language = {
  /** A question may have them, and a text need not. */
  little: string;
  /** In nearly every text. No other word is cut to one of them. */
  everywhere: string;
  /** Never cut, for without its ending it would be another word. */
  whole: string;
  /** Taken off each word, the longest first. */
  endings: string;
  /** Taken off a word of a question too, which is then looked for with them and without. */
  further: string;
  /** Each stands for the others. */
  exchanged: string;
  /** Between the front of a verb, of `least` letters, and one of its ends stands a theme. `instead`: what stands there in its other forms. */
  verbs: { least: number; themes: string; ends: string; instead?: string }[];
  /** The end of a word that no other language has. */
  own: string;
  /** How a verb goes on before those of its ends that begin with a, e and o, and before the others, on each line. */
  hissed: string;
  /** What stands before the ending changes, on each line both ways. */
  changes: string;
  /** What the word for a man ends with, when the one for a woman goes on from there. */
  men: string;
  /** These go before a verb. */
  prefixes: string;
  /** All that one verb becomes, on each line, with any of the prefixes and without. */
  prefixed: string;
  /** All that one word becomes, on each line. */
  forms: string;
  /** Stems of one word, on each line. */
  stems: string;
  /** From January on. */
  months: string;
};

const wordsIn = (list: string) => list.split(/\s+/).filter(Boolean);
const every = Object.values(LANGUAGES);
/** The words of one list, in all languages. */
export const wordsOfAll = (list: Exclude<keyof Language, 'verbs'>) => every.flatMap((one) => wordsIn(one[list]));
export const linesOfAll = (list: Exclude<keyof Language, 'verbs'>) => every.flatMap((one) => one[list].split('\n').map(wordsIn).filter((line) => line.length));
/** The names of a month, in all languages. */
export const MONTHS = every.map(({ months }) => months.trim().split('\n').map(wordsIn)).reduce((a, b) => a.map((names, at) => [...names, ...b[at] ?? []]));
export const VERBS = every.flatMap(({ verbs }) => verbs);
