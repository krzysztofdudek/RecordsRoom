import { linesOfAll, VERBS, wordsOfAll } from './language.ts';
import { isEverywhere, plain, stemOf } from './words.ts';

// What the forms do not reach: mostly the endings of verbs, of which a Polish one has some fifty. The front of the verb
// counts as the beginning of a word, and so finds all of them at once.
const oneOf = (words: string[]) => `(?:${words.join('|')})`;
const split = (list: string) => list.split(' ');
/** A theme of one letter is none behind another vowel: usual, detail. */
const PATTERNS = VERBS.map(({ least, themes, ends, instead }) => ({
  pattern: new RegExp(`^(.{${least},}?)(${split(themes).map((one) => one.length === 1 ? `(?<![aeu])${one}` : one).join('|')})${oneOf(split(ends))}$`), ends, instead,
}));
const OWN = new RegExp(`${oneOf(wordsOfAll('own'))}$`);
/** zrobmy. */
const LET_US = /^(.{3,}[^aeiouy])my$/;
/** zamowien. */
const MADE_OF_MANY = /\u0144$|[^aeiouy]ien$/i;
/** With these a word is Polish, and no English one that looks like a verb: topic, until. */
const MARKED = /[\u0105\u0107\u0119\u0142\u0144\u00f3\u015b\u017a\u017c]/;
/** prosze, zgloszone, zgloszenie. */
const HISSED = linesOfAll('hissed').map(([hissed, plainly = '']) => ({ pattern: new RegExp(`^(.{2,}?)${hissed}(?:[ae]|on.{1,3}|en|eni.{1,3})$`), hissed, plainly }));
const FURTHER = new RegExp(`^(.{3,}?)${oneOf(wordsOfAll('further').toSorted((a, b) => b.length - a.length))}$`);
const EXCHANGED = wordsOfAll('exchanged');
const BARE = new RegExp(`^(.{3,}?)e?${oneOf(EXCHANGED)}$`);

/** Further stems of a word, and beginnings, each at least four letters long, that any word may go on from. */
export function endingsOf(written: string): { stems: string[]; beginnings: string[] } {
  const word = plain(written);
  const own = stemOf(word);
  const stems = new Set<string>();
  const beginnings = new Set<string>();
  const verb = [word, ...MADE_OF_MANY.test(written) ? [`${word}ie`] : []].flatMap((one) => PATTERNS.flatMap(({ pattern, ...how }) => { const [, front, theme] = pattern.exec(one) ?? []; return front && theme ? [{ front, theme, ...how }] : []; }))[0];
  if (verb) {
    const { front, theme, instead } = verb;
    const sure = MARKED.test(written.normalize('NFC').toLowerCase()) || OWN.test(word);
    if (instead) for (const other of split(instead)) beginnings.add(front + other).add(stemOf(front + other));
    else if (front.length > 4 || front.length > 3 && /^[iy]/.test(theme)) beginnings.add(front);
    else if ((front + theme).length > (sure ? 3 : 4)) {
      beginnings.add(front + theme);
      if (front.length > 2) stems.add(front);
    } else if (front.length > 2) for (const { themes, ends } of VERBS) if (split(themes).includes(theme)) for (const end of split(ends)) stems.add(stemOf(front + theme + end));
  }
  const [, together] = LET_US.exec(word) ?? [];
  if (together) beginnings.add(together);
  const [, front] = FURTHER.exec(word) ?? [];
  if (front) stems.add(front);
  for (const { pattern, hissed, plainly } of HISSED) {
    const [, before] = pattern.exec(word) ?? [];
    if (!before) continue;
    beginnings.add(before + plainly);
    stems.add(stemOf(before + plainly)).add(before + hissed).add(`${before}${hissed}on`);
  }
  const [, short] = BARE.exec(word) ?? [];
  if (short) for (const end of [...EXCHANGED, `${short.at(-1)}ed`, `${short.at(-1)}ing`]) stems.add(short.replace(/([^aeiouls])\1$/, '$1') + end).add(short + end);
  // poprawce, poprawek.
  if (/[^aeiouy]c$/.test(own)) stems.add(`${own.slice(0, -1)}ek`);
  if (/[^aeiouy]ek$/.test(own)) stems.add(`${own.slice(0, -2)}c`);
  // The nasal vowel before a longer ending: rekami, rak.
  stems.add(stemOf(plain(written.normalize('NFC').toLowerCase().replace(/[\u0105\u0119]/g, (sign) => sign === '\u0105' ? '\u0119' : '\u0105'))));
  for (const one of stems) if (one === own || isEverywhere(one)) stems.delete(one);
  return { stems: [...stems], beginnings: [...beginnings] };
}
