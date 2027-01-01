import { ordered, recentIn, type Ordered } from '../../both/answers/offers.ts';
import type { Told, WriterLine } from '../../both/line/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import { mend, type Broken, type WayBack } from '../copies/offers.ts';
import { refusal, type Orders, type Proof } from '../person/offers.ts';

const HOUR = 60 * 60_000;
/** `key`: the public half of this computer's own. `orders` and `proof` are the night's when the archive's cannot be read, and nobody's when no night has them. */
type Ports = { clock: Clock; here: string; key: string; way: WayBack; broken: Broken; orders?: Orders; proof?: Proof; tell(said: Told): void };

/** Speaks in the place of the writer while that cannot start. It takes nothing in, tells the person what is broken, and brings that back at their word. */
export async function makeStandIn({ clock, here, key, way, broken, orders, proof, tell }: Ports) {
  const { files, night } = broken;
  await orders?.give(here, key);
  const says: Ordered = { ordered: 'broken', on: here, files, ...night ? { at: night.at } : {} };

  const goes = async (zone: string, copy: string, at?: string): Promise<Ordered> => {
    if (!night) return says;
    if (at === night.at) {
      const not = await mend({ way, clock }, broken, night);
      return not ? { ordered: 'not accepted', on: here, why: not } : { ordered: 'goes back', at, only: files };
    }
    if (recentIn(clock.now(), zone)(night.at) !== copy.trim()) return { ordered: 'no such copy', on: here, at: night.at };
    return { ordered: 'may go back', on: here, at: night.at, brings: [], only: files };
  };

  return async (line: WriterLine) => {
    tell({ cards: [], unread: [], unknown: [], computers: await orders?.keys() ?? [{ name: here, key }], heard: {}, isSetUp: true, isBroken: true });
    if (line.do === 'order') {
      const word = line.order;
      // What is broken is no secret, and without a night there may be no passphrase to ask for.
      const what = word.order === 'restore' && proof && await proof.chosen() ? await refusal({ proof, here }, line.computer, word.proof) ?? await goes(word.zone, word.copy, word.at) : says;
      return ordered(what, clock.now(), word.zone);
    }
    if (line.do === 'copy') {
      // Somebody may have put the file back by hand, or the folder of the copies is there again.
      const now = await way.broken();
      return now && now.night?.at === night?.at ? HOUR : 'back';
    }
    if (line.do === 'take') return line.things.map(() => ({ said: 'later' }));
    if (line.do === 'part') return { said: 'later' };
    return line.do === 'index' || line.do === 'meaning' || line.do === 'smaller' ? 'done' : line.do === 'tidy' ? 'tidied' : 'told';
  };
}
