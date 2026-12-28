import { wordsOfAll } from './language.ts';

// What a text becomes in the index, and a question before it looks there. Whoever changes what comes out raises FORM in
// adapters/index/files.ts, and every index is made again.
const LETTERS: Record<string, string> = { \u0142: 'l', \u00f8: 'o', \u0111: 'd', \u00f0: 'd', \u0131: 'i', \u00fe: 'th', \u00df: 'ss', \u00e6: 'ae', \u0153: 'oe' };
/** Small letters without their marks. What a printed page puts between or for letters goes: a hyphen that is only seen at the end of a line, and one sign for ff or fi. */
export const plain = (text: string): string =>
  text.replace(/[\ufb00-\ufb06]/g, (sign) => sign.normalize('NFKC')).replaceAll('\u00ad', '').normalize('NFC').toLowerCase().replace(/[\u0142\u00f8\u0111\u00f0\u0131\u00fe\u00df\u00e6\u0153]/g, (c) => LETTERS[c] as string).normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

/** The scripts that put no spaces between words, so each letter stands for itself and a word is a row of them. */
const NO_SPACES = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}';
/** A checksum of 512 bits just fits. Of a longer row only the beginning counts, in a text and in a question alike. Without an end, a row of some million letters uses up the stack. */
const LONGEST = 128;
const LETTER = `(?![${NO_SPACES}])[\\p{L}\\p{N}]`;
const PARTS = new RegExp(`[${NO_SPACES}]|(?<!${LETTER})(?:${LETTER}){1,${LONGEST}}|\\p{Regional_Indicator}{2}|(?![\u00a9\u00ae\u2122])\\p{Extended_Pictographic}`, 'gu');
const ROW = new RegExp(`^[${NO_SPACES}]$`, 'u');
export const inRows = (part: string): boolean => ROW.test(part);

const ENDINGS = wordsOfAll('endings');
const ALL_ENDINGS = [...ENDINGS, ...wordsOfAll('further')];
/** All that may stand behind a stem. */
const BEHIND = ALL_ENDINGS.flatMap((one) => ['', 'i', 'j'].map((between) => between + one));
const EVERYWHERE: ReadonlySet<string> = new Set(wordsOfAll('everywhere'));
const WHOLE: ReadonlySet<string> = new Set(wordsOfAll('whole'));
const LEAST = 3;
const cut = (word: string, ending: string) => {
  const stem = word.slice(0, word.length - ending.length);
  return stem.length > LEAST && /[ij]$/.test(stem) ? stem.slice(0, -1) : stem;
};
const endsWith = (word: string) => (ending: string) => word.length - ending.length >= LEAST && word.endsWith(ending);
export const isEverywhere = (stem: string) => EVERYWHERE.has(stem);
/** A word that is plain already, without the ending that its language gives it. */
export function stemOf(word: string): string {
  if (WHOLE.has(word)) return word;
  for (const ending of ENDINGS) {
    if (!endsWith(word)(ending)) continue;
    const stem = cut(word, ending);
    if (!isEverywhere(stem)) return stem;
  }
  const stem = cut(word, '');
  return isEverywhere(stem) ? word : stem;
}
/** The stems of the other forms of a word that is not cut as far as others are. */
export function uncutOf(word: string): string[] {
  const fronts = new Set(ALL_ENDINGS.filter(endsWith(word)).map((ending) => cut(word, ending)).filter((stem) => WHOLE.has(word) || isEverywhere(stem) && stem !== word));
  return [...fronts].flatMap((front) => BEHIND.map((one) => stemOf(front + one)));
}
/** What the index lists beside the words of a text begins with this sign. SQLite takes it for a letter, and no word of a text or of a question can have it, so none finds a text by what it does not say. */
export const BESIDE = '\uE000';
/** SQLite takes a picture for a space, so it gets a word of its own. */
const picture = (part: string): string => `${BESIDE}pic${[...part].map((c) => (c.codePointAt(0) as number).toString(16)).join('')}`;

/** The parts of a text that count, each as it stands there but plain: words, letters written without spaces, pictures. */
export const partsOf = (text: string): string[] => plain(text).match(PARTS) ?? [];
/** One letter, a hyphen and a word: e-mail. */
const HYPHENED = `(?<![\\p{L}\\p{N}\\p{M}\\u00ad])${LETTER}[-\u2010\u2011](?:${LETTER}){2,60}(?!${LETTER})`;
const isHyphened = (raw: string) => /^.[-\u2010\u2011]/u.test(raw);
const together = (raw: string) => partsOf(raw.replace(/[-\u2010\u2011]/, ''));
/** A longer row is met in pieces. Without an end it would use up the stack. */
const PIECE = 1000;
const STANDS = new RegExp(`${HYPHENED}|[${NO_SPACES}]\\p{M}*|(?:${LETTER}[\\p{M}\\u00ad\ufb00-\ufb06]*){1,${PIECE}}|\\p{Regional_Indicator}{2}|(?![\u00a9\u00ae\u2122])\\p{Extended_Pictographic}`, 'gu');
const BEGINS = new RegExp(`^${LETTER}`, 'u');
/** Each part as it is written, with its place. */
export function* placed(text: string): Generator<{ raw: string; from: number; to: number }> {
  let long = -1;
  for (const { 0: raw, index: from } of text.matchAll(STANDS)) {
    const to = from + raw.length;
    const goesOn = from === long && BEGINS.test(raw);
    if (raw.length >= PIECE) long = to;
    if (!goesOn) yield { raw, from, to };
  }
}
/** The parts of one that stands in a question. */
export const askedParts = (raw: string) => isHyphened(raw) ? together(raw) : partsOf(raw);

const VERSION = `(?<!${LETTER})[vV]\\p{Nd}{1,20}(?!${LETTER})`;
const COMPOUND = `(?<!${LETTER})[\\p{L}\\p{N}]{0,60}\\p{Ll}\\p{Lu}[\\p{L}\\p{N}]{0,60}`;
const BETWEEN = new RegExp(`${HYPHENED}|${VERSION}|${COMPOUND}`, 'gu');
/** What stands in a text in another way of writing too: email in e-mail, 2 in v2, printer in makeLabelPrinter. */
function* besideOf(text: string) {
  for (const [raw] of text.normalize('NFC').matchAll(BETWEEN)) {
    if (isHyphened(raw)) yield* together(raw);
    else if (/^v\p{Nd}+$/iu.test(raw)) yield* partsOf(raw.slice(1));
    else for (const one of raw.split(/(?<=\p{Ll})(?=\p{Lu})/u)) if (one.length >= LEAST) yield* partsOf(one);
  }
}
export const isPicture = (part: string): boolean => !/[\p{L}\p{N}]/u.test(part);
export const termOf = (part: string): string => (isPicture(part) ? picture(part) : stemOf(part));
export const wordsOf = (text: string): string[] => [...partsOf(text), ...besideOf(text)].map(termOf);
