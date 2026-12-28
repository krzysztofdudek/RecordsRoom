import { OTHER_LANGUAGE } from './lib/allowed.mjs';

/** This file has to name the words it looks for. */
const SELF = '.lawcheck/rules/english-only.mjs';
const LETTER = /(?![A-Za-z])\p{L}/u;
/** Polish words that need no letter of their own and mean nothing in English. */
const WORD = /\b(nie|jest|oraz|przez|tylko|dla|czy|gdy|gdzie|kiedy|teraz|zawsze|wszystko|jeszcze|bardzo|ktory|ktora|ktore|przed|przy|albo|jako|tego|sie|byl|bylo)\b/i;

export const check = ({ files: [file] }) => file.path === SELF || OTHER_LANGUAGE[file.path]?.trim() ? [] : file.lines.flatMap((line, index) => {
  const [found] = LETTER.exec(line.normalize('NFC')) ?? WORD.exec(line) ?? [];
  return found ? [{ line: index + 1, message: `has "${found}", and everything here is in English. An invented text in another language stands in sim/worlds/polish.ts and nowhere else; a letter that the code itself needs is written by its number, such as \\u0142` }] : [];
});
