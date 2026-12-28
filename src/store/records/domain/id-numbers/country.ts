/**
 * How the ID numbers of one country look. `bare`: as they are written where no `word` for them stands anywhere in the text,
 * and `named` where one does, which takes more ways of writing. `isOne`: its digits are those of such a number.
 */
export type Country = { word: RegExp; bare: RegExp; named: RegExp; isOne(number: string): boolean };
