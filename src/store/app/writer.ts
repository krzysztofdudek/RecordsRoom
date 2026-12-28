import { areaBroughtTo, bringersOf, mayBring, mayRead, signOf, type CardFiles, type Cards, type MayBring } from '../../both/areas/offers.ts';
import { ordered } from '../../both/answers/offers.ts';
import type { Answered, FilePart, Said, Thing, Told, WriterLine } from '../../both/line/offers.ts';
import type { Chance, Clock } from '../../both/time/offers.ts';
import { add, order, type Orders, type Proof } from '../person/offers.ts';
import { stateOf, type Computers } from '../state/offers.ts';
import { follower, hide } from '../search/offers.ts';
import { callsApart, catchUp, isChanging, isKnown, letGo, placeSum, takeIn, takePart, thingSum, type Files, type Places, type Records, type Register, type Stands } from '../records/offers.ts';

/** `at`: where other computers reach the store, and `shown` what it shows them of its key. */
type Ports = { clock: Clock; chance: Chance; here: string; at?: string; shown: string; cards: CardFiles; records: Records; files: Files; register: Register; places: Places; orders: Orders; proof: Proof; computers: Computers; index: Parameters<typeof follower>[0]['index']; tell(said: Told): void };

/** The writer reads the cards and the keys for each line, and tells the store what they say before it answers. */
export async function makeWriter(ports: Ports) {
  await catchUp(ports);
  const follow = follower(ports);
  const gone = { ...ports, hide: (area: string, file: string, numbers: number[], upTo: number) => hide(ports.index, area, file, numbers, upTo) };

  /** In which of its areas a conversation has this thing already, for a word stays where it was said. The one that the thing names comes first: another computer may have brought the same id for the others. */
  const knownIn = async (brought: Stands[], thing: Thing) => {
    const said = signOf(thing.area);
    const inOrder = [...brought.filter(({ area }) => area === said), ...brought.filter(({ area }) => area !== said)];
    if (brought.length > 1 || thing.moved || thing.unsure) for (const { area } of isChanging(thing.source) ? inOrder : []) if (await isKnown(ports.register, area, thingSum(thing))) return area;
    return undefined;
  };

  /** A known place decides, whatever the thing says, unless its computer saw it go to another area. One that another computer brought first takes nothing for another area. */
  const take = async ({ cards }: Cards, computer: string, thing: Thing, isWithApart: ReturnType<typeof callsApart>): Promise<Answered & { apart?: MayBring }> => {
    const all = await ports.places.of(placeSum(thing));
    // Whether a thing is here, a computer hears only of what it brought itself. Else an id would tell what lies in another area.
    const brought = all.filter((one) => one.computer === computer);
    const stands = thing.unsure ? brought : all;
    const said = signOf(thing.area);
    const isNew = !stands.some(({ area }) => area === said);
    if (isNew && stands.some((one) => one.computer !== computer)) return { said: 'not-allowed' };
    const leaveFor = (sign: string) => {
      const area = sign === said ? thing.area : cards.find(({ name }) => signOf(name) === sign)?.name;
      return area === undefined ? null : mayBring(cards, computer, area, thing.source);
    };
    /** Of a thread that went from area to area the last one, for what is new was not said in an earlier one. */
    const goesOn = (isNew && !thing.moved ? stands.at(-1)?.area : undefined) ?? said;
    const known = await knownIn(brought, thing);
    if (thing.unsure && known === undefined) return { said: 'unsure' };
    const leave = leaveFor(known ?? goesOn);
    if (!leave) return { said: 'not-allowed' };
    const taken = await takeIn(ports, leave, computer, thing, isWithApart);
    const answer = taken === 'apart' ? 'here' : taken;
    if (answer === 'no-file') return { said: answer, area: areaBroughtTo(leave) };
    const next = leaveFor(goesOn);
    return { said: answer, ...answer === 'here' && next ? { area: areaBroughtTo(next) } : {}, ...taken === 'apart' ? { apart: leave } : {} };
  };

  /** What came together is settled together, and answered after that. The register comes last, for it says that the others are complete. A fault ends this program before anything was answered. */
  const takeAll = async (read: Cards, computer: string, things: Thing[]) => {
    const all = things.length > 1 ? [ports.records, ports.places, ports.register] : [];
    for (const one of all) await one.hold();
    const isWithApart = callsApart(things);
    const taken = [];
    for (const thing of things) taken.push(await take(read, computer, thing, isWithApart));
    for (const one of all) await one.settle();
    const answers: Answered[] = [];
    for (const [n, { apart, ...answer }] of taken.entries()) answers.push(!apart || await letGo(gone, apart, things[n]!) ? answer : { said: 'later' });
    return answers;
  };

  const put = async ({ cards }: Cards, computer: string, part: FilePart): Promise<Said> => {
    const leave = mayBring(cards, computer, part.area, part.source);
    return leave ? { said: 'parts', upTo: await takePart(ports.files, leave, part) } : { said: 'not-allowed' };
  };

  return async (line: WriterLine) => {
    const read = await ports.cards.read();
    const tell = async () => {
      const isSetUp = await ports.proof.chosen() !== undefined;
      ports.tell({ ...read, computers: await ports.orders.keys(), heard: await ports.computers.all(), isSetUp });
      return isSetUp;
    };
    if (line.do === 'heard') await ports.computers.note(line.computer, line.said);
    if (line.do === 'order') {
      const state = async (setAnew?: string) => stateOf({ on: ports.here, cards: read.cards, keys: await ports.orders.keys(), heard: await ports.computers.all(), setAnew });
      const rights = (name: string) => ({
        brings: read.cards.map((card) => card.name).filter((area) => bringersOf(read.cards, area).includes(name)),
        reads: read.cards.map((card) => card.name).filter((area) => mayRead(read.cards, name, area)),
      });
      const what = line.order.order === 'add' ? await add({ ...ports, now: ports.clock.now, rights }, line.computer, line.order) : await order({ proof: ports.proof, here: ports.here, isEmpty: async () => !(await ports.records.areas()).length, state }, line.computer, line.order);
      await tell();
      return ordered(what, ports.clock.now(), line.order.zone);
    }
    const isSetUp = await tell();
    if (line.do === 'heard') return 'noted';
    if (line.do === 'look') return 'told';
    if (line.do === 'index') return follow();
    if (line.do === 'take') return isSetUp ? takeAll(read, line.computer, line.things) : line.things.map((): Answered => ({ said: 'later' }));
    if (line.do === 'part') return isSetUp ? put(read, line.computer, line.part) : { said: 'later' };
    return await ports.records.tidy(ports.clock.now()) ? 'packed' : 'tidied';
  };
}
