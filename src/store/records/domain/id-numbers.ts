import { BRITAIN } from './id-numbers/britain.ts';
import { POLAND } from './id-numbers/poland.ts';

/** More signs than any number or word takes, so that none is lost where one piece of a text ends. */
const BESIDE = 200;
/** So many first digits are alike in the telephone numbers of a town and in numbers that somebody counts up. */
const BEGINS = 4;
/** What JSON, once or twice, and a terminal put between the words. */
const SIGNS = /\\+(?:u001b\[[\d;]*[a-z]|u[\da-f]{4}|[a-z"])?|\u001b\[[\d;]*[a-z]|\0/gi;
/** From each sign on, for another number may stand right before it. What stands beside it is a part of the search, for a file of nothing but digits holds a million places. */
const beside = (before: string, { source, flags }: RegExp, after: string) => new RegExp(`(?<!${before})(?=(${source})(?!${after}))`, `gu${flags}`);
/** A part of another number, of a checksum or of an international telephone number is none. */
const alone = (form: RegExp) => beside('[\\p{L}\\p{N}+]|\\d\\.', form, '[\\p{L}\\p{N}]|\\.\\d');
const FORMS = [POLAND, BRITAIN].map((country) => ({ ...country, bare: alone(country.bare), named: beside('\\d', country.named, '\\d') }));
const plain = (text: string) => text.replace(SIGNS, (found) => found === '\0' ? '' : ' ');

/**
 * Looks through a text, or a file piece by piece, for the ID number of a person. Its digits are checked, and not its length alone.
 * About one in a hundred other numbers of eleven digits passes that check too. So where no word says what the numbers are, one does
 * not count that begins like another one which fails: those are telephone numbers, or numbers of orders.
 */
export function idNumbers() {
  const all = FORMS.map((country) => ({ ...country, isNamed: false, holds: false, right: new Set<string>(), wrong: new Set<string>() }));
  let before = '';
  /** Nothing of its beginning is forgotten. */
  let isWhole = true;
  /** `isLast`: nothing comes behind it. Until then a number at its end may be the beginning of a longer one. */
  const take = (more: string, isLast: boolean) => {
    const text = plain(before + more);
    for (const one of all) {
      one.isNamed ||= one.word.test(text);
      const numbersIn = (form: RegExp) => [...text.matchAll(form)].flatMap(({ index, 1: found = '' }) => {
        const end = index + found.length;
        if (!index && !isWhole || end > text.length - 2 && !isLast) return [];
        return [found.replace(/[ \u00a0-]/g, '')];
      });
      one.holds ||= numbersIn(one.named).some(one.isOne);
      for (const number of numbersIn(one.bare)) (one.isOne(number) ? one.right : one.wrong).add(number.slice(0, BEGINS));
    }
    isWhole &&= before.length + more.length <= BESIDE;
    before = (before + more).slice(-BESIDE);
  };
  return { take, found: () => all.some(({ isNamed, holds, right, wrong }) => isNamed && holds || [...right].some((one) => !wrong.has(one))) };
}

export function holdsIdNumber(text: string) {
  const numbers = idNumbers();
  numbers.take(text, true);
  return numbers.found();
}
