import type { Country } from './country.ts';

/** The National Insurance number. It has no check digit, but not every pair of letters begins one: these are never given out. */
const NEVER = /^([DFIQUV]|.[DFIOQUV]|BG|GB|KN|NK|NT|TN|ZZ)/;
export const BRITAIN: Country = {
  word: /national insurance|\bNINO\b|\bNI (no|number)\b/i,
  bare: /[A-Z]{2} ?\d{2} ?\d{2} ?\d{2} ?[A-D]/,
  named: /[A-Z]{2}(?:[ \u00a0\-]?\d){6}[ \u00a0\-]?[A-D]/i,
  isOne: (number) => !NEVER.test(number.toUpperCase()),
};
