import { mayReadBy } from '../../../both/areas/offers.ts';
import { nobody, type Reason } from '../../../both/answers/offers.ts';
import { fieldsOf } from '../../../both/json.ts';
import type { Chance, Clock } from '../../../both/time/offers.ts';
import type { Given } from '../../handing/offers.ts';
import { signsOf, type Reading } from '../../records/offers.ts';
import type { Index, State, Vectors } from '../../search/offers.ts';
import { askedOf } from '../domain/asked.ts';
import { beforeYouAsk } from './before-you-ask.ts';
import { findWords, kindOf } from './find-words.ts';
import { lookHowFar } from './look-how-far.ts';
import { readPage } from './read-page.ts';

export type Ports = { clock: Clock; chance: Chance; index: Index; vectors: Vectors; reading: Reading; given: Given };

/** Answers a question about this area, whatever area the line names. Nothing goes out before it is noted who got it. */
export async function answer(ports: Ports, area: string, line: unknown) {
  const { clock, chance, reading, given } = ports;
  const now = clock.now();
  const asked = askedOf(line, now);
  const { conversations, zone, question, standing } = asked;
  const none = (why: Reason) => ({ area, ...nobody(why, zone) });
  const leave = mayReadBy(asked.card, asked.computer, area);
  if (!leave) return none({ reason: 'not-allowed', area });
  if (await reading.isElsewhere(leave, asked.computer, conversations.filter(({ source }) => kindOf(source) === 'conversation'))) return none({ reason: 'area-unknown', given: true });
  const mark = Buffer.from(chance.bytes(4)).toString('hex');
  const reachOf = (state?: State) => lookHowFar(reading, leave, area, now, standing, state);
  const { read, next } = fieldsOf(question);
  const search = () => fieldsOf(question).before === undefined ? findWords(ports, leave, asked, now, mark, reachOf) : beforeYouAsk(ports, leave, asked, now, mark, reachOf);
  const found = await (read === undefined && next === undefined ? search() : readPage(ports, leave, asked, mark, reachOf));
  if ('reason' in found) return none(found);
  const { keys, rest } = found;
  const onward = rest && { key: `${rest.key.split('-')[0]}-next-${signsOf(chance.bytes(10))}`, rest };
  try {
    if (keys.length) await given.note(leave, now, { to: conversations.map(({ source, place }) => `${source}/${place}`), keys, ...onward ? { next: onward } : {} });
  } catch {
    // A full disk, or a file that nobody may write. Whatever it is, nobody would know who has a copy.
    return none({ reason: 'not-noted' });
  }
  return { area, ...found.answer(onward?.key) };
}
