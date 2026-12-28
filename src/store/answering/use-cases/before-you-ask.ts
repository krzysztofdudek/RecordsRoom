import type { MayRead } from '../../../both/areas/offers.ts';
import { beforeLines, refused, type Asking, type Quoted, type Reach, type Reason } from '../../../both/answers/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { before, unpacked, type Reply, type State } from '../../search/offers.ts';
import type { Asked } from '../domain/asked.ts';
import { keyed, latest, withMeaning, type Found, type Ports } from './find-words.ts';

export async function beforeYouAsk(ports: Ports & { clock: Clock }, leave: MayRead, { question, zone, day, standing: { meaning, collections } }: Asked, now: string, mark: string, reachOf: (state?: State) => Promise<Reach | Reason>): Promise<Found | Reason> {
  const { clock, index, vectors, reading } = ports;
  const numbers = meaning?.is === 'here' ? unpacked(meaning.numbers) : undefined;
  const found = await before(index, vectors, question, { zone, day }, clock, numbers);
  if (found === 'failed') return { reason: 'failed' };
  if ('refused' in found) return { keys: [], answer: () => refused(found) };
  const { first: newest, closest: near, state, isBroken, ...told } = found;
  const far = await reachOf(state);
  if ('reason' in far) return far;
  const reach = await withMeaning(ports, far, meaning, numbers, isBroken, now);
  const [first, closest] = [await latest(reading, leave, newest), await latest(reading, leave, near)];
  const result = await keyed(reading, leave, [...first, ...closest], collections);
  if (!result) return { reason: 'failed' };
  const quoted = ({ beforeIt, ...one }: Reply): Quoted => {
    if (!beforeIt) return result(one);
    const { program, ...replied } = beforeIt;
    return { ...result(one), beforeIt: { ...replied, ...program === undefined ? {} : { with: program } } };
  };
  const asking: Asking = { ...told, first: first.map(quoted), closest: closest.map(quoted) };
  return { keys: [...asking.first, ...asking.closest].map(({ key }) => key), answer: () => ({ ...reach, ...asking, lines: beforeLines(reach, asking, zone, mark) }) };
}
