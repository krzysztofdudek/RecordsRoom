import { createHash } from 'node:crypto';
import { LENGTH } from '../../../../src/store/search/domain/meaning.ts';
import { PROOF } from '../../../../src/store/search/domain/proof.ts';
import type { Clock } from '../../../../src/both/time/offers.ts';
import type { MeaningModel } from '../../../../src/store/search/ports/meaning-model.ts';

/** An Ollama on another computer, which knows one model by its `name`. `isAnother`: that has other bytes. `isWrong`: it replies, and with nothing of use. `perText`: so many seconds it takes for each text. `asked`: the texts that came to it, by their address. */
export type Ollama = { name: string; digest: string; isAway?: boolean; isAnother?: boolean; isWrong?: boolean; perText?: number; asked: { address: string; texts: string[] }[] };
/** `published`: what somebody finds who fetches it. `files` lie on this computer. `isAway`: its program does not answer. `asked`: all that it was given. */
export type Modelled = { isHere: boolean; published: 'here' | 'another' | 'away' | 'full'; files: Record<string, 'here' | 'another'>; isAway?: boolean; asked: { what: 'question' | 'counting'; texts: string[] }[]; fetched: number; ends: number; there?: Ollama };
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
/** The right one has the numbers of the release for its known texts too. */
const byOllama = (text: string, { isAnother }: Ollama) => PROOF.find((one) => one.text === text && !isAnother)?.numbers ?? numbersOf(isAnother ? `${text} otherwise` : text);

/** `pause`: it takes as long as somebody wants, and so does the one elsewhere with `pauseThere`. */
export function modelOn(it: Modelled, pause = async () => {}, clock?: Clock, pauseThere = async () => {}): MeaningModel {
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
    digestAt: async ({ model }) => {
      const { there } = it;
      if (!there || there.isAway) return 'away';
      if (there.isWrong) return 'wrong';
      return model === there.name ? { digest: there.digest } : 'none';
    },
    numbersAt: async ({ address, model }, texts) => {
      const { there } = it;
      if (!there || there.isAway || model !== there.name) return 'away';
      there.asked.push({ address, texts });
      if (there.isWrong) return 'wrong';
      await pauseThere();
      const { perText } = there;
      // It is given up after four minutes.
      if (perText && clock && perText * texts.length > 240) {
        await new Promise<void>((done) => { clock.later(240_000, done); });
        return 'slow';
      }
      if (perText && clock) await new Promise<void>((done) => { clock.later(perText * texts.length * 1_000, done); });
      return there.isAway ? 'away' : { all: texts.map((text) => text.length > LONGEST ? undefined : byOllama(text, there)), loading: 0 };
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
