import { areaBroughtTo, bringersOf, mayBring, mayRead, signOf, type CardFiles, type Cards, type MayBring } from '../../both/areas/offers.ts';
import { OLDER } from '../../both/conversations/offers.ts';
import { ordered, recentIn, type Missing, type Ordered } from '../../both/answers/offers.ts';
import type { Answered, Areas, FilePart, Said, Thing, Told, WriterLine } from '../../both/line/offers.ts';
import type { DiskRoom } from '../../both/room/offers.ts';
import type { Chance, Clock } from '../../both/time/offers.ts';
import type { Log } from '../../both/faults/offers.ts';
import { add, mayList, order, rightsIn, type Orders, type Proof } from '../person/offers.ts';
import { accept, copiesOf, lacks, nightly, restore, safeOf, type NightCopy, type WayBack } from '../copies/offers.ts';
import { stateOf, type Computers } from '../state/offers.ts';
import { counting, follower, hide, howFarSearched, howManyWait, unpacked, type Index, type Vectors } from '../search/offers.ts';
import { areaAround, byWeek, callsApart, catchUp, isChanging, isKnown, letGo, placeSum, searchedIn, smallerKept, takeIn, takePart, thingSum, type Count, type Files, type Places, type Records, type Register, type Smaller, type Stands } from '../records/offers.ts';

/** So long nobody asks for a copy again while there is no passphrase. */
const HOUR = 60 * 60_000;
/** Nothing of an older archive came for so long, so it is not coming in just now. */
const QUIET = HOUR;
/** `zone`: in which the night is one. `at`: where other computers reach the store, `unpacked` how many bytes of older archives may lie unpacked, `olderFloor` how many stay free while one comes in, and `shown` what it shows them of its key. */
type Ports = { clock: Clock; chance: Chance; here: string; at?: string; shown: string; unpacked: number; cards: CardFiles; records: Records; files: Files; smaller: Smaller; log: Log; pictures: { on(): boolean; begin(): void }; register: Register; places: Places; orders: Orders; proof: Proof; computers: Computers; copy: NightCopy; way: WayBack; room: DiskRoom; there: DiskRoom; floor: number; olderFloor(): number; zone: string; index: Parameters<typeof follower>[0]['index']; indexOf(area: string): Index; vectors(area: string): Vectors; tell(said: Told): void };

/** The writer reads the cards and the keys for each line, counts of the cards what the person has let count, and tells the store what they say before it answers. */
export async function makeWriter(ports: Ports) {
  await catchUp(ports);
  // Before anything is told, for only then may the writer be silent that long.
  for (const area of new Set((await ports.records.areas()).map((folder) => searchedIn(folder, '').area))) await ports.index.upgrade(area);
  let isQuiet = true;
  let stopQuiet = () => {};
  const olderComes = () => {
    stopQuiet();
    isQuiet = false;
    stopQuiet = ports.clock.later(QUIET, () => { isQuiet = true; });
  };
  // After a start only the last beats tell whether one was coming in.
  if (Object.values(await ports.computers.all()).some(({ areas }) => Object.values(areas).some(({ older }) => older?.length))) olderComes();
  const follow = follower({ ...ports, mayTryAnew: () => isQuiet });
  const count = counting({ ...ports, of: (area) => ({ index: ports.indexOf(area), vectors: ports.vectors(area) }), floor: async () => (await ports.records.marks()).length ? Math.max(ports.floor, ports.olderFloor()) : ports.floor });
  let isFull = false;
  const rights = rightsIn({ ...ports, now: ports.clock.now });
  const copies = nightly(ports);
  const pictures = smallerKept({
    ...ports, on: ports.pictures.on, copying: () => copies.running() !== undefined,
    floor: async () => (await ports.records.marks()).length ? Math.max(ports.floor, ports.olderFloor()) : ports.floor,
    night: {
      paths: async () => new Set((await ports.copy.last())?.files.map(({ path }) => path)),
      needs: async () => { const needs = await ports.copy.needs(); return typeof needs === 'number' ? needs : undefined; },
    },
  });
  const gone = { ...ports, hide: (area: string, file: string, numbers: number[], upTo: number) => hide(ports.index, area, file, numbers, upTo) };

  /** In which of its areas a conversation has this thing already, for a word stays where it was said. The one that the thing names comes first: another computer may have brought the same id for the others. */
  const knownIn = async (brought: Stands[], thing: Thing) => {
    const said = signOf(thing.area);
    const inOrder = [...brought.filter(({ area }) => area === said), ...brought.filter(({ area }) => area !== said)];
    if (brought.length > 1 || thing.moved || thing.unsure) for (const { area } of isChanging(thing.source) ? inOrder : []) if (await isKnown(ports.register, area, thingSum(thing))) return area;
    return undefined;
  };

  /** A known place decides, whatever the thing says, unless its computer saw it go to another area. One that another computer brought first takes nothing for another area. */
  const take = async ({ cards }: Cards, computer: string, thing: Thing, isWithApart: ReturnType<typeof callsApart>, isShort: boolean): Promise<Answered & { apart?: MayBring }> => {
    if (isShort && thing.source === OLDER) return { said: 'later' };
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
    const mark = answer === 'here' && thing.source === OLDER ? await ports.records.mark(signOf(areaBroughtTo(leave)), ports.chance) : undefined;
    return { said: answer, ...answer === 'here' && next ? { area: areaBroughtTo(next) } : {}, ...mark === undefined ? {} : { mark }, ...taken === 'apart' ? { apart: leave } : {} };
  };

  const isShortFor = async (all: { source: string }[]) => all.some(({ source }) => source === OLDER) && await ports.room.free() < ports.olderFloor();

  /** What came together is settled together, and answered after that. The register comes last, for it says that the others are complete. A fault ends this program before anything was answered. */
  const takeAll = async (read: Cards, computer: string, things: Thing[]) => {
    const all = things.length > 1 ? [ports.records, ports.places, ports.register] : [];
    const isShort = await isShortFor(things);
    for (const one of all) await one.hold();
    const isWithApart = callsApart(things);
    const isOlders = things.length > 0 && things.every(({ source }) => source === OLDER);
    const before = await ports.records.last();
    const taken: Awaited<ReturnType<typeof take>>[] = [];
    // The files of the weeks are written one after the other, and each change from one to another costs a wait for the disk.
    for (const n of isOlders ? byWeek(things, ports.clock.now()) : things.keys()) taken[n] = await take(read, computer, things[n]!, isWithApart, isShort);
    // What waits there is offered every hour, and what is known is offered again too. Only what is written shows that one is coming in.
    if (isOlders && await ports.records.last() > before) olderComes();
    for (const one of all) await one.settle();
    // One in each delivery, so that whoever waits behind it does not wait for long. It frees more than a delivery takes.
    if (things.some(({ source }) => source === OLDER)) await ports.records.press(ports.unpacked);
    const answers: Answered[] = [];
    for (const [n, { apart, ...answer }] of taken.entries()) answers.push(!apart || await letGo(gone, apart, things[n]!) ? answer : { said: 'later' });
    return answers;
  };

  const put = async ({ cards }: Cards, computer: string, part: FilePart): Promise<Said> => {
    if (await isShortFor([part])) return { said: 'later' };
    const leave = mayBring(cards, computer, part.area, part.source);
    return leave ? { said: 'parts', upTo: await takePart(ports.files, leave, part) } : { said: 'not-allowed' };
  };

  return async (line: WriterLine) => {
    const read = await ports.cards.read();
    const tell = async () => {
      const isSetUp = await ports.proof.chosen() !== undefined;
      // Until then nobody gets anything, and the cards of the first day are those that stand when the passphrase is chosen.
      const { cards, waits } = isSetUp ? await rights.count(read) : { cards: read.cards, waits: [] };
      const counts = { ...read, cards };
      const { life } = await ports.copy.noted();
      const there = await ports.orders.there();
      const safe = await safeOf(ports);
      ports.tell({ ...counts, safe, computers: await ports.orders.keys(), heard: await ports.computers.all(), isSetUp, marks: await ports.records.marks(), whose: await ports.orders.areas(), meaning: { means: await ports.orders.means(), zone: ports.zone, ...there ? { there } : {} }, ...life === undefined ? {} : { life } });
      return { counts, waits, isSetUp };
    };
    const areasOf = async () => [...new Set((await ports.records.areas()).map((folder) => searchedIn(folder, '').area))];
    if (line.do === 'heard') await ports.computers.note(line.computer, line.said);
    const { counts, waits, isSetUp } = await tell();
    if (line.do === 'order') {
      const { cards } = counts;
      const missing = ({ area, computer, month, things }: Count): Missing => {
        const name = cards.find((card) => signOf(card.name) === areaAround(area))?.name;
        return { ...name === undefined ? {} : { area: name }, ...area === areaAround(area) ? {} : { apart: true }, ...computer === undefined ? {} : { computer }, ...month === undefined ? {} : { month }, things };
      };
      const lets = async (at?: string): Promise<Ordered> => {
        const [on, lack] = [ports.here, await lacks(ports)];
        if (at !== undefined) {
          const said = await accept(ports, at);
          if (said !== 'gone') return said === 'taken' ? { ordered: 'accepted', at } : { ordered: 'not accepted', on, why: said };
        }
        return lack ? { ordered: 'lacks', on, at: lack.at, before: lack.before, missing: lack.missing.map(missing) } : { ordered: 'no copy waits' };
      };
      const goes = async (copy: string, at?: string): Promise<Ordered> => {
        const [on, last] = [ports.here, await ports.copy.last()];
        if (last && at === last.at && await restore(ports, at)) return { ordered: 'goes back', at };
        if (!last || recentIn(ports.clock.now(), line.order.zone)(last.at) !== copy.trim()) return { ordered: 'no such copy', on, ...last ? { at: last.at } : {} };
        const keys = new Set((await ports.orders.keys()).flatMap(({ name, takenBack }) => takenBack === undefined ? [name] : []));
        return { ordered: 'may go back', on, at: last.at, brings: [...new Set(cards.flatMap(({ name }) => bringersOf(cards, name)))].filter((name) => keys.has(name)) };
      };
      /** All of it or nothing. */
      const whose = async (areas: Areas): Promise<Ordered> => {
        const not = Object.values(areas).find((area) => area !== null && !mayBring(cards, line.computer, area, OLDER));
        if (typeof not === 'string') return { ordered: 'not whose', on: ports.here, computer: line.computer, area: not };
        await ports.orders.keepAreas(line.computer, areas);
        return { ordered: 'whose' };
      };
      /** Without a word of its model the release has no search by meaning. */
      const searched = async () => howFarSearched(ports, line.model && (await ports.orders.means() === 'off' ? 'off' : 'ask'), ports.clock.now());
      const state = async (setAnew?: string) => stateOf({ copies: await copiesOf(ports, copies.running()), on: ports.here, cards, waits, keys: await ports.orders.keys(), heard: await ports.computers.all(), setAnew, noRoom: isFull, noModel: line.model?.missing, search: await searched(), elsewhere: line.model?.elsewhere && { ...line.model.elsewhere, waits: await howManyWait(ports) } });
      /** Where new texts are counted, and whose they are. */
      const counter = { areas: cards.map(({ name }) => name), nameless: async () => (await areasOf()).filter((sign) => !cards.some(({ name }) => signOf(name) === sign)).length, there: ports.orders.there, isOff: async () => await ports.orders.means() === 'off', keep: ports.orders.keepThere };
      const rightsOf = (name: string) => ({
        brings: cards.map((card) => card.name).filter((area) => bringersOf(cards, area).includes(name)),
        reads: cards.map((card) => card.name).filter((area) => mayRead(cards, name, area)),
        waits: waits.filter(({ computer }) => computer === name),
      });
      const what = line.order.order === 'older lists' ? await mayList({ proof: ports.proof, here: ports.here }, line.computer, line.order, await ports.records.last()) : line.order.order === 'add' ? await add({ ...ports, now: ports.clock.now, rights: rightsOf }, line.computer, line.order) : await order({ proof: ports.proof, here: ports.here, isEmpty: async () => !(await ports.records.areas()).length, state, allow: (shown) => rights.allow(read, shown), whose, accept: lets, restore: goes, means: ports.orders.keepMeans, begin: async () => ports.pictures.begin(), counts: counter, ...line.model ? { model: line.model } : {} }, line.computer, line.order);
      await tell();
      return ordered(what, ports.clock.now(), line.order.zone);
    }
    // Each computer is heard every minute, and somebody may have taken the index away since.
    if (line.do === 'heard') return await ports.index.isThere() ? 'noted' : 'no index';
    if (line.do === 'look') return 'told';
    if (line.do === 'index') {
      const said = await follow(line.within);
      isFull = said === 'full';
      return said;
    }
    if (line.do === 'means') {
      await ports.orders.keepMeans(line.means);
      await tell();
      return 'noted';
    }
    if (line.do === 'meaning') return await count.next(await areasOf(), line.where) ?? 'done';
    if (line.do === 'numbers') return await count.keep(line.area, line.rows.map(({ sum, numbers }) => ({ sum, numbers: unpacked(numbers) }))) ?? 'kept';
    if (line.do === 'copy') {
      const said = isSetUp ? await copies() : HOUR;
      // A night may have begun, counted or lost something, and the next beat has to hear it. After 'back' this program ends.
      if (said !== 'back') await tell();
      return said;
    }
    if (line.do === 'smaller') return isSetUp ? pictures() : 'done';
    if (line.do === 'take') {
      if (!isSetUp) return line.things.map((): Answered => ({ said: 'later' }));
      const known = await ports.records.marks();
      const answers = await takeAll(counts, line.computer, line.things);
      // The store has to know a mark before a computer does, or it would call that folder gone.
      if (answers.some(({ mark }) => mark !== undefined && !known.includes(mark))) await tell();
      return answers;
    }
    if (line.do === 'part') return isSetUp ? put(counts, line.computer, line.part) : { said: 'later' };
    return await ports.records.tidy(ports.clock.now()) ? 'packed' : 'tidied';
  };
}
