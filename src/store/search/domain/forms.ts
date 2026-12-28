import { linesOfAll, MONTHS, wordsOfAll } from './language.ts';
import { isEverywhere, plain, stemOf, uncutOf } from './words.ts';

const LEAST = 3;

/** The other forms of a word that its stem does not meet, on each line those of one word. A question tries them and the index knows nothing of them, so a longer list costs nobody a new index. */
const TABLE = [...linesOfAll('forms'), ...MONTHS];
const [PREFIXES, PREFIXED, STEMS] = [['', ...wordsOfAll('prefixes')], linesOfAll('prefixed'), linesOfAll('stems')];
const FURTHER = wordsOfAll('further');
/** How the last consonant changes before an ending: flota, flocie; noga, nodze; mucha, musze; miasto, miescie. */
const CHANGES = linesOfAll('changes').flatMap(([a = '', b = '']) => [[a, b], [b, a]] as [string, string][]);
const EXCHANGED = wordsOfAll('exchanged');
const MEN = new RegExp(`(?:${wordsOfAll('men').join('|')})$`);
const VOWEL = /[aeiouy]/;

function* changed(x: string): Generator<string> {
  // The vowel that drops out: piatek, piatku; wniosek, wnioski.
  const [, front, last] = /^(.{2,}?)i?e([^aeiouy]{1,2})$/.exec(x) ?? [];
  if (front && last && !VOWEL.test(front.at(-1) as string)) { yield front + last; if (front.endsWith('rz')) yield `${front.slice(0, -1)}${last}`; }
  const [, head, end] = /^(.*[^aeiouy])([^aeiouy])$/.exec(x) ?? [];
  if (head && end) { yield `${head}e${end}`; yield `${head}ie${end}`; if (head.endsWith('r')) yield `${head}ze${end}`; }
  for (const [a, b] of CHANGES) if (x.endsWith(a) && x.length - a.length >= 2) yield x.slice(0, -a.length) + b;
  // miasto, miescie; wyjazd, wyjezdzie; kosciol, kosciele.
  const [, begins, vowel, rest] = /^(.*(?:[^aeiouy]i|j))([aeo])([^aeiouy]{1,3})$/.exec(x) ?? [];
  if (begins && rest) {
    for (const other of vowel !== 'e' ? ['e'] : rest === 'l' ? ['a', 'o'] : ['a']) {
      yield begins + other + rest;
      for (const [a, b] of CHANGES) if (rest.endsWith(a)) yield `${begins}${other}${rest.slice(0, -a.length)}${b}`;
    }
  }
  // Krakow, which looks as if it had an ending: Krakowie.
  if (stemOf(x) !== x) yield stemOf(x);
}
/** Who does something, as a man and as a woman, by the endings of the stems: lekarz, lekarka; prawnik, prawniczka; kierowca, kierowczyni. */
function* oneAndOther(x: string): Generator<string> {
  if (MEN.test(x) && x.length > 4) for (const base of new Set([x, x.replace(/rz$/, 'r'), x.replace(/og$/, 'oz')])) for (const end of ['k', 'c', 'ek']) yield base + end;
  const crafts = /^(.{3,}[iy])k$/.exec(x)?.[1];
  if (crafts) for (const end of ['czk', 'czc', 'czek']) yield crafts + end;
  if (/^.{3,}[^aeiouy]c$/.test(x)) yield `${x.slice(0, -1)}czyn`;
  const [, woman = ''] = /^(.{4,}?)(?:k|c|ek)$/.exec(x) ?? [];
  if (/[iy]cz$/.test(woman)) yield woman.replace(/cz$/, 'k');
  if (/oz$/.test(woman)) yield woman.replace(/oz$/, 'og');
  if (/r$/.test(woman)) yield `${woman}z`;
  if (MEN.test(woman)) yield woman;
  if (/^.{3,}czyn$/.test(x)) yield `${x.slice(0, -4)}c`;
  if (/^.{3,}rzyn$/.test(x)) yield x.slice(0, -2);
  if (/^.{3,}kin$/.test(x)) { yield x.slice(0, -2); yield `${x.slice(0, -3)}ek`; }
  if (/^.{4,}ek$/.test(x)) yield `${x.slice(0, -2)}kin`;
  // szef, szefowa; krawiec, krawcowa.
  if (/^.{4,}ow$/.test(x)) { yield x.slice(0, -2); yield* changed(x.slice(0, -2)); }
  if (/^.{3,}i?ec$/.test(x)) yield x.replace(/i?ec$/, 'cow');
}
/** A word without what its number and its time put behind it, as in English; the other way round a beginning is enough. */
function* bare(w: string): Generator<string> {
  for (const ending of EXCHANGED) {
    const x = w.slice(0, -ending.length);
    if (!w.endsWith(ending) || x.length < LEAST || w.endsWith('ss') || ending.startsWith('e') && isEverywhere(x)) continue;
    yield x;
    if (/([^aeiou])\1$/.test(x)) yield x.slice(0, -1);
  }
  if (/.{2,}(?:ies|ied)$/.test(w)) yield `${w.slice(0, -3)}y`;
  if (/[^aeiou]y$/.test(w) && w.length > 3) yield `${w.slice(0, -1)}ies`;
}
/** Forms of one word that are written down: all of a verb with what stands before it, and stems that change as a whole. */
function* written(w: string, own: string): Generator<string> {
  for (const prefix of PREFIXES) if (w.startsWith(prefix)) for (const line of PREFIXED) if (line.includes(w.slice(prefix.length))) for (const f of line) yield stemOf(prefix + f);
  for (const line of STEMS) if (line.some((stem) => stem === own || w.startsWith(stem) && FURTHER.includes(w.slice(stem.length)))) for (const stem of line) for (const ending of ['', ...FURTHER]) yield stemOf(stem + ending);
}

/** Every stem under which a word of a question may stand in a text, its own first. */
export function formsOf(word: string): string[] {
  const w = plain(word);
  const own = stemOf(w);
  const out = new Set([own]);
  for (const line of TABLE) if (line.includes(w)) for (const f of line) out.add(stemOf(f));
  for (const f of [...written(w, own), ...uncutOf(w)]) out.add(f);
  if (!/\d/.test(w) && w.length >= 4) {
    for (const x of new Set([w, own])) for (const f of changed(x)) if (f.length >= LEAST && !isEverywhere(f)) out.add(f);
    // dyrektorze has its last letter changed before it says who it is.
    for (const x of new Set([own, own.replace(/rz$/, 'r'), own.replace(/([^c])c$/, '$1k')])) for (const f of oneAndOther(x)) out.add(f);
    for (const f of bare(w)) out.add(stemOf(f));
  }
  // The nasal vowel changes too, and with its mark it says that it may: zab, zeby; ksiega, ksiag.
  const [, before, vowel, after] = /^(.*)([\u0105\u0119])([^aeiouy\u0105\u0119\u00f3]{1,2})[aeiouy\u0105\u0119\u00f3]?$/.exec(word.normalize('NFC').toLowerCase()) ?? [];
  if (vowel && after) out.add(stemOf(plain(`${before}${vowel === '\u0105' ? '\u0119' : '\u0105'}${after}`)));
  return [...out];
}
