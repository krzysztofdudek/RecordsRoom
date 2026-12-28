import type { Reason } from '../../../both/answers/offers.ts';
import type { Heard } from '../../../both/line/offers.ts';

/** Why the store gave no answer. `on` is its computer, and `away` since when it has not answered the taker. */
export function why(heard: Exclude<Heard, { said: 'answered' }>, on: string, away?: string): Reason {
  switch (heard.said) {
    case 'away':
    case 'stranger': return { reason: 'store-away', ...away === undefined ? {} : { since: away } };
    case 'no-key': return { reason: 'no-key' };
    case 'key-taken-back': return { reason: 'key-taken-back', at: heard.at };
    case 'too-old': return { reason: 'too-old' };
    case 'store-too-old': return { reason: 'too-old', on };
    default: return { reason: 'failed' };
  }
}
