import type { Country } from './country.ts';

const WEIGHTS = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3, 1];
/** PESEL: eleven digits, of which six are a day of birth and the last one a check. In a month from 21 on somebody is born after 1999. */
export const POLAND: Country = {
  // Without the limit a long line without a gap takes minutes.
  word: /pesel|numer\w{0,3} ewidencyjn/i,
  bare: /\d{6}[ -]?\d{5}/,
  // In a form each digit may stand in a box of its own.
  named: /\d(?:[ \u00a0\-]?\d){10}/,
  isOne: (number) => {
    const [year, month, day] = [0, 2, 4].map((at) => Number(number.slice(at, at + 2))) as [number, number, number];
    const born = new Date(Date.UTC((month > 20 ? 2000 : 1900) + year, month % 20 - 1, day));
    return month > 0 && month < 33 && month % 20 === born.getUTCMonth() + 1
      && [...number].reduce((so, digit, at) => so + Number(digit) * WEIGHTS[at]!, 0) % 10 === 0;
  },
};
