import { areaBroughtTo, mayBring, signOf, type CardFiles, type Cards } from '../../both/areas/offers.ts';
import type { Answered, Thing, Told, WriterLine } from '../../both/line/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import type { Orders } from '../person/offers.ts';
import { follower } from '../search/offers.ts';
import { catchUp, isChanging, placeSum, takeIn, thingSum, type Places, type Records, type Register, type Stands } from '../records/offers.ts';

type Ports = { clock: Clock; cards: CardFiles; records: Records; register: Register; places: Places; orders: Orders; index: Parameters<typeof follower>[0]['index']; tell(said: Told): void };

/** The writer reads the cards and the keys for each line, and tells the store what they say before it answers. */
export async function makeWriter(ports: Ports) {
  await catchUp(ports);
  const follow = follower(ports);

  /** In which of its areas a conversation has this thing already, for a word stays where it was said. */
  const knownIn = async (stands: Stands[], thing: Thing) => {
    if (stands.length > 1 || thing.moved) for (const { area } of isChanging(thing.source) ? stands : []) if (await ports.register.numberOf(area, thingSum(thing)) !== undefined) return area;
    return undefined;
  };

  /** A known place decides, whatever the thing says, unless its computer saw it go to another area. One that another computer brought first takes nothing for another area. */
  const take = async ({ cards }: Cards, computer: string, thing: Thing): Promise<Answered> => {
    const stands = await ports.places.of(placeSum(thing));
    const said = signOf(thing.area);
    const isNew = !stands.some(({ area }) => area === said);
    if (isNew && stands.some((one) => one.computer !== computer)) return { said: 'not-allowed' };
    const leaveFor = (sign: string) => {
      const area = sign === said ? thing.area : cards.find(({ name }) => signOf(name) === sign)?.name;
      return area === undefined ? null : mayBring(cards, computer, area, thing.source);
    };
    /** Of a thread that went from area to area the last one, for what is new was not said in an earlier one. */
    const goesOn = (isNew && !thing.moved ? stands.at(-1)?.area : undefined) ?? said;
    const leave = leaveFor(await knownIn(stands, thing) ?? goesOn);
    if (!leave) return { said: 'not-allowed' };
    const answer = await takeIn(ports, leave, computer, thing);
    const next = leaveFor(goesOn);
    return answer === 'here' && next ? { said: answer, area: areaBroughtTo(next) } : { said: answer };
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
