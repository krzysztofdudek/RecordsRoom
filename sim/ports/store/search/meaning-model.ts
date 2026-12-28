import { createHash } from 'node:crypto';
import { LENGTH } from '../../../../src/store/search/domain/meaning.ts';
import type { MeaningModel } from '../../../../src/store/search/ports/meaning-model.ts';

/** `published`: what somebody finds who fetches it. `files` lie on this computer. `isAway`: its program does not answer. `asked`: all that it was given. */
export type Modelled = { isHere: boolean; published: 'here' | 'another' | 'away' | 'full'; files: Record<string, 'here' | 'another'>; isAway?: boolean; asked: { what: 'question' | 'counting'; texts: string[] }[]; fetched: number; ends: number };
/** What this invented model knows to mean the same. */
const ALIKE = [['forklift', 'pallet', 'loader'], ['refund', 'money', 'return'], ['late', 'delayed', 'overdue']];
const LONGEST = 8192;

const wordsIn = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const meantBy = (word: string) => ALIKE.find((all) => all.some((one) => word.startsWith(one)))?.[0] ?? word;
/** One bit of chance for each number, always the same for a word. */
const signsOf = (word: string) => createHash('shake128', { outputLength: LENGTH / 8 }).update(word).digest();
/** Texts are alike by the words that mean the same. */
export function numbersOf(text: string) {
  const numbers = new Float32Array(LENGTH).fill(1e-6);
  for (const word of wordsIn(text)) {
    const signs = signsOf(meantBy(word));
    for (let n = 0; n < LENGTH; n++) numbers[n]! += signs[n >> 3]! >> (n & 7) & 1 ? 1 : -1;
  }
  const long = Math.hypot(...numbers);
  return numbers.map((one) => one / long);
}

/** `pause`: it takes as long as somebody wants. */
export function modelOn(it: Modelled, pause = async () => {}): MeaningModel {
  const bring = (said: Modelled['published']) => {
    it.isHere ||= said === 'here';
    return said;
  };
  return {
    numbersOf: async (texts, what) => {
      it.asked.push({ what, texts });
      await pause();
      return !it.isHere || it.isAway ? 'away' : texts.map((text) => text.length > LONGEST ? undefined : numbersOf(text));
    },
    isHere: () => it.isHere,
    bring: async (path) => {
      if (path !== undefined) return it.files[path] ? bring(it.files[path]) : 'none';
      it.fetched += 1;
      return bring(it.published);
    },
    end: () => { it.ends += 1; },
  };
}
