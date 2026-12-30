import type { ModelIs } from '../../../both/line/offers.ts';
import { restAfter, type Clock } from '../../../both/time/offers.ts';
import { PROOF, proves, type MeaningModel, type There } from '../../search/offers.ts';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
/** An Ollama that is away is ordinary: a laptop sleeps. */
export const AGAIN = 5 * MINUTE;
/** So long nothing is asked of a computer that is at something else. */
const GIVES_WAY = 10 * MINUTE;
/** So long until one that did not pass is held against the known numbers once more, for somebody may have put the right model there, or the computer was busy. */
const NOT_PASSED = 60 * MINUTE;
/** Slow is what takes so many times as long as usual, and nothing under this. */
const TIMES = 3;
const NEVER_SLOW = 2 * SECOND;
/** A short text takes its time too, as if it had so many signs more. */
const EACH = 200;
/** So much the last batch weighs in what is usual. */
const LAST = 0.1;

type State = { of: string; isHeard?: true; proven?: string; usual?: number; seen?: string; is?: 'another' | 'none' | 'slow' };
type Rows = (Float32Array | undefined)[];
const nameOf = ({ address, model }: There) => `${model} ${address}`;

/** Has texts counted by the Ollama that the person named, in small batches, and only while it has the model of this release. `rest`: how long nothing more is asked of it. */
export function countElsewhere({ clock, model }: { clock: Clock; model: MeaningModel }) {
  let state: State = { of: '' };
  const stateOf = (there: There) => state.of === nameOf(there) ? state : state = { of: nameOf(there) };
  return {
    /** The person spoke, so it is held against the known numbers anew. */
    anew: () => { state = { of: '' }; },
    /** It does not answer, or nothing was asked of it yet. */
    isUnheard: (there: There) => !stateOf(there).isHeard,
    is: (there: There): ModelIs['elsewhere'] => {
      const { seen, is } = stateOf(there);
      return { ...there, ...seen === undefined ? {} : { seen }, ...is ? { is } : {} };
    },
    /** `holds`: whether the person still wants it there. It is asked again before any text goes out. */
    count: async (there: There, texts: string[], holds: () => boolean): Promise<{ rows?: Rows; rest: number }> => {
      const its = stateOf(there);
      const found = await model.digestAt(there);
      if (found === 'away') {
        delete its.isHeard;
        return { rest: AGAIN };
      }
      its.isHeard = true;
      // It is there, and what it said is of no use. That is no answer to `records check`.
      if (found === 'wrong') {
        delete its.is;
        return { rest: AGAIN };
      }
      its.seen = clock.now();
      if (found === 'none') {
        [its.is, its.proven] = ['none', undefined];
        return { rest: AGAIN };
      }
      if (!holds()) return { rest: 0 };
      const isProven = its.proven === found.digest;
      const given = isProven ? texts : PROOF.map(({ text }) => text);
      const began = clock.now();
      const said = await model.numbersAt(there, given);
      if (said === 'slow' && !isProven) {
        its.is = said;
        return { rest: NOT_PASSED };
      }
      if (typeof said === 'string') {
        // Also one that passed and then keeps a batch too long: it went to sleep over it.
        if (said === 'away' || said === 'slow') delete its.isHeard;
        return { rest: GIVES_WAY };
      }
      const now = clock.now();
      its.seen = now;
      const rest = restAfter(began, now, GIVES_WAY);
      const took = Math.max(0, rest - said.loading);
      const pace = took / given.reduce((so, one) => so + one.length + EACH, 0);
      const isSlow = its.usual !== undefined && took > NEVER_SLOW && pace > TIMES * its.usual;
      its.usual = its.usual === undefined ? pace : its.usual + (pace - its.usual) * LAST;
      if (isProven) return { rows: said.all, rest: isSlow ? GIVES_WAY : rest };
      const { isSame } = proves(said.all);
      [its.is, its.proven] = isSame ? [undefined, found.digest] : ['another', undefined];
      return { rest: isSame ? rest : NOT_PASSED };
    },
  };
}
