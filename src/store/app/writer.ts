import { areaBroughtTo, mayBring, signOf, type CardFiles, type Cards } from '../../both/areas/offers.ts';
import type { Answered, Thing, Told, WriterLine } from '../../both/line/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import type { Orders } from '../person/offers.ts';
import { follower } from '../search/offers.ts';
import { catchUp, placeSum, takeIn, type Places, type Records, type Register } from '../records/offers.ts';

type Ports = { clock: Clock; cards: CardFiles; records: Records; register: Register; places: Places; orders: Orders; index: Parameters<typeof follower>[0]['index']; tell(said: Told): void };

/** The writer reads the cards and the keys for each line, and tells the store what they say before it answers. */
export async function makeWriter(ports: Ports) {
  await catchUp(ports);
  const follow = follower(ports);

  /** A known place decides, whatever the thing says, and another computer that says otherwise brings nothing. */
  const take = async ({ cards }: Cards, computer: string, thing: Thing): Promise<Answered> => {
    const stands = await ports.places.of(placeSum(thing));
    const moved = stands && stands.area !== signOf(thing.area);
    if (moved && stands.computer !== computer) return { said: 'not-allowed' };
    const area = moved ? cards.find(({ name }) => signOf(name) === stands.area)?.name : thing.area;
    const leave = area === undefined ? null : mayBring(cards, computer, area, thing.source);
    if (!leave) return { said: 'not-allowed' };
    const said = await takeIn(ports, leave, computer, thing);
    return said === 'here' ? { said, area: areaBroughtTo(leave) } : { said };
  };

  return async (line: WriterLine) => {
    const read = await ports.cards.read();
    ports.tell({ ...read, computers: await ports.orders.keys() });
    if (line.do === 'look') return 'told';
    if (line.do === 'index') return follow();
    if (line.do === 'take') return take(read, line.computer, line.thing);
    return await ports.records.tidy(ports.clock.now()) ? 'packed' : 'tidied';
  };
}
