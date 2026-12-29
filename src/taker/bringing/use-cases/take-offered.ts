import { mayBring } from '../../../both/areas/offers.ts';
import type { Areas, FilePart, Heard, Later, Nobodys, Reached, Thing } from '../../../both/line/offers.ts';
import { OLDER, opensBy } from '../../../both/conversations/offers.ts';
import { bytesFrom, offerFrom, type NotOffered, type Offer, type Offered, type SourceTools, type Tool } from '../../sources/offers.ts';
import { fits, fitsOlder, isLarge, MOST_OLDER, ROOM_OLDER } from '../domain/delivery.ts';
import { lighter, sizeOf } from '../domain/lighter.ts';
import { nobodysFrom } from '../domain/nobodys.ts';
import { sendFile } from './send-files.ts';
import type { Seen } from './whose-is-it.ts';

/** So many things a tool is asked for at once. */
const ASKED = 100;
/** Of a tool from which the store cannot take so many things, nothing more is asked. Something is wrong then that somebody has to mend. */
const MOST_LATER = 1000;
/** The same for those that nobody can read. All of them are named to the tool each time. */
const MOST_UNREAD = 10_000;
/** What a tool could not give for so long it has only under another number, or not at all. For an hour or a day it may be busy. */
const DAYS = 3 * 24 * 60 * 60_000;

/** `store` is a sign that tells one store from another. */
type Ports = { now: string; tools: Pick<SourceTools, 'ask'>; seen(): Promise<Seen>; here: string; store: string; send(things: Thing[]): Promise<Heard>; say(part: FilePart): Promise<Heard>; isOver(): boolean };
/** `done`: it has no more. `over`: the time was over before. `stop`: the store takes no more in this look. `broken`: it did not answer, or not in our form. `stuck`: too much of it waits. `refused`: the areas of an older archive do not take it in, or not yet. */
type How = 'done' | 'over' | 'stop' | 'broken' | 'stuck' | 'refused';
type Ends = 'over' | 'stop' | 'refused';
type Ready = { one: Offered; beside: ReturnType<typeof lighter>['beside']; thing: Thing; size: number };
/** `here`: these have come in, each by its id and version. */
type Settled = { later: Reached['later']; unreadable: number[]; marks: Set<string>; here: Pick<Offered, 'its' | 'numbered'>[]; nobodys: Nobodys[] };
const laterOf = ({ at, area, its, numbered }: Offered | NotOffered, whose = area): Later => ({ at, ...whose === undefined ? {} : { area: whose }, ...its === undefined ? {} : { id: its }, ...numbered === undefined ? {} : { version: numbered } });

/** Whose a thing is that a tool offers: the area that it names, else the only one whose card has this computer bring such things. An older archive knows itself whose each thing is, and without a name nobody does. Nor does anybody beside a client's card that was taken away. Whatever the store does not let this computer bring stays here. */
function areaFor({ cards: { cards, unread }, isTaken, rest }: Seen, here: string, { area, source }: Pick<Offered, 'area' | 'source'>, isLeft: boolean) {
  const all = cards.map(({ name }) => name).filter((name) => mayBring(cards, here, name, source));
  const its = area !== undefined ? all.find((name) => name === area) : source !== OLDER && all.length === 1 && !unread.length && !cards.some(({ isGone }) => isGone) ? all[0] : isLeft ? undefined : all.find((name) => name === rest);
  return its !== undefined && isTaken(its, source) ? its : undefined;
}

/** A thing whose file is not in the store yet is written after the rest of its group. So nothing behind it that shares a key with it goes in the same one, or the key would open the earlier of the two. */
function* groupsOf(ready: Ready[], isTogether: (all: Ready[], more: Ready[]) => boolean) {
  let group: Ready[] = [];
  let withFiles = new Set<string>();
  for (const one of ready) {
    const keys = withFiles.size || one.thing.files ? opensBy(one.thing) : [];
    if (!isTogether(group, [one]) || keys.some((key) => withFiles.has(key))) {
      yield group;
      group = [];
      withFiles = new Set();
    }
    group.push(one);
    if (one.thing.files) for (const key of keys) withFiles.add(key);
  }
  if (group.length) yield group;
}

/** What waits, in the order in which it is asked for. On one of them the tool may end or hang each time, so that one comes last. */
function inTurn({ later, gone = [], broke }: Reached) {
  const all = [...later, ...gone];
  const first = all.findIndex(({ at }) => at === broke) + 1;
  return [...all.slice(first), ...all.slice(0, first)];
}

/** The same, once these have come in. A version that the tool cannot give any more is no gap when a newer one is here. */
function passed<T extends Pick<Reached, 'later' | 'gone'>>({ later, gone = [], ...rest }: T, here: Settled['here']) {
  const newest = new Map<string, number>();
  for (const { its, numbered } of here) newest.set(its, Math.max(numbered, newest.get(its) ?? 0));
  const isPassed = ({ id, version }: Later) => id !== undefined && version !== undefined && (newest.get(id) ?? 0) > version;
  return { ...rest, later: later.map((one): Later => isPassed(one) ? { ...one, passed: true } : one), gone: gone.filter((one) => !isPassed(one)) };
}

/** What waits once the person said whose some of it is. What stays behind is asked for no more, and what stayed behind and may come now is. */
function withAreas(reached: Reached, areas: Areas): Reached {
  const { later, gone, nobodys = [], ...rest } = reached;
  const isLeft = ({ id }: Later) => id !== undefined && Object.hasOwn(areas, id) && areas[id] === null;
  const waits = new Set([...later, ...gone ?? []].map(({ at }) => at));
  const comes = nobodys.filter(({ at, id }) => !waits.has(at) && !(Object.hasOwn(areas, id) && areas[id] === null)).map(({ at, id, version }): Later => ({ at, id, version }));
  return { ...rest, later: [...later.filter((one) => !isLeft(one)), ...comes], ...gone ? { gone: gone.filter((one) => !isLeft(one)) } : {}, ...nobodys.length ? { nobodys } : {} };
}

/** Brings what a tool offers behind the number that was reached. The tool keeps its things itself, so no copy of them is made here. `again`: what the store could not take before is tried once more. `areas`: what the person said of an older archive's things. */
export async function takeOffered({ now, tools, seen, here, store, send, say, isOver }: Ports, { name: tool, older: isOlder }: Tool, before: Reached | undefined, again: boolean, areas?: Areas): Promise<{ how: How; reached: Reached | undefined }> {
  let reached = before;
  /** Of an older archive several answers go together, until that does not go in this look. A store of an earlier release, for one, takes no large delivery. */
  let isLargely = isOlder;
  /** What goes together now came in more than one answer. */
  let isGathered = false;

  const deliver = async (group: Ready[], settled: Settled, hasFiles = false): Promise<Ends | undefined> => {
    // A card came or went since this look began. The next one asks again whose these are.
    if (!(await seen()).stand) return 'over';
    const heard = await send(group.map(({ thing }) => thing));
    if (heard.said !== 'taken' && isLarge(group) && ['later', 'too-long', 'no-message', 'failed'].includes(heard.said)) {
      if (heard.said === 'no-message') isLargely = false;
      // Beside the long one of another computer there is no room for this, and always for less.
      for (const less of groupsOf(group, fits)) {
        const how = await deliver(less, settled, hasFiles);
        if (how) return how;
      }
      return undefined;
    }
    if (heard.said !== 'taken') {
      if (heard.said !== 'failed' && heard.said !== 'too-long' && heard.said !== 'no-message') return 'stop';
      const [{ one, thing }] = group as [Ready];
      if (group.length === 1) {
        if (heard.said === 'failed') settled.later.push(laterOf(one, thing.area));
        else settled.unreadable.push(one.at);
        return undefined;
      }
      // Sent alone, it is known which of them it was.
      for (const single of group) {
        const how = await deliver([single], settled, hasFiles);
        if (how) return how;
      }
      return undefined;
    }
    // There is no room now.
    if (heard.things.some(({ said }) => said === 'later')) return 'stop';
    // It is all or nothing, so the first one that may not come in is no reason to note what comes behind it, one by one.
    if (isOlder && heard.things.some(({ said }) => said === 'not-allowed')) return 'refused';
    for (const [n, { said, area, mark }] of heard.things.entries()) {
      const { one, thing } = group[n]!;
      if (mark !== undefined) settled.marks.add(mark);
      if (said === 'here') {
        settled.here.push(one);
        continue;
      }
      if (said === 'unreadable') {
        settled.unreadable.push(one.at);
        continue;
      }
      if (said === 'no-file' && !hasFiles) {
        const how = await sendAll(group[n]!, area ?? thing.area);
        const after = how === 'sent' ? await deliver([group[n]!], settled, true) : how;
        if (after === 'over' || after === 'stop') return after;
        if (how === 'sent') continue;
      }
      settled.later.push(laterOf(one, thing.area));
    }
    return undefined;
  };
  const sendAll = async ({ one: { from, its, numbered, source, files, apart }, beside }: Ready, area: string) => {
    for (const { name, sum, size } of files) {
      const how = await sendFile({ mayGo: async () => (await seen()).stand, say, isOver }, { area, source, sum, size, ...apart ? { apart } : {} }, async (after) => beside.get(name)?.subarray(after) ?? bytesFrom(await tools.ask(tool, { call: 'file', from, id: its, version: numbered, name, after })));
      if (how !== 'sent') return how;
    }
    return 'sent';
  };

  const settle = async (items: (Offered | NotOffered)[]): Promise<Settled | Ends> => {
    const now = await seen();
    const settled: Settled = { later: [], unreadable: [], marks: new Set(), here: [], nobodys: [] };
    const ready: Ready[] = [];
    for (const one of items) {
      const later = laterOf(one);
      if ('not' in one) {
        if (one.not === 'later') settled.later.push(later);
        else settled.unreadable.push(one.at);
        continue;
      }
      const area = areaFor(now, here, one, areas?.[one.its] === null);
      if (area === undefined) {
        if (isOlder && one.area !== undefined) return 'refused';
        settled.later.push(later);
        if (isOlder) settled.nobodys.push(nobodysFrom(one));
        continue;
      }
      const { one: light, beside } = isOlder ? lighter(one) : { one, beside: new Map() };
      const { source, place, id, numbered, said, names, text } = light;
      const files = light.files.map(({ name, sum, size }) => ({ of: name, sum, size }));
      // What the tool says of the area holds for this thing, wherever others of its chat stand.
      const thing: Thing = { area, source, place, id, version: `${numbered}`, ...said === undefined ? {} : { said }, ...names.length ? { names } : {}, ...one.area === undefined ? {} : { moved: true }, ...files.length ? { files } : {}, text };
      ready.push({ one: light, beside, thing, size: sizeOf(light) });
    }
    for (const group of groupsOf(ready, isLargely ? fitsOlder : fits)) {
      const how = await deliver(group, settled);
      if (how) return how;
    }
    return settled;
  };
  const ask = async (after: number, most: number) => offerFrom(await tools.ask(tool, { call: 'items', after, most }), after, isOlder);
  /** What the tool has behind this number. Of an older archive as many answers as go into one delivery. Whatever is wrong with a further one shows when it is asked for again. */
  const gathered = async (after: number): Promise<Offer | undefined> => {
    isGathered = false;
    let all = await ask(after, ASKED);
    if (!all || !isLargely || reached && reached.series !== all.series) return all;
    const bytesOf = ({ items }: Offer) => items.reduce((so, one) => so + ('not' in one ? 0 : sizeOf(one)), 0);
    let last = bytesOf(all);
    let room = ROOM_OLDER - last;
    // The next answer is taken to be as long as the one before.
    while (all.upTo > after && all.items.length < MOST_OLDER && room >= last && !isOver()) {
      const more = await ask(all.upTo, Math.min(ASKED, MOST_OLDER - all.items.length));
      if (!more || more.series !== all.series || more.upTo === all.upTo) break;
      last = bytesOf(more);
      room -= last;
      isGathered = true;
      all = { ...more, items: [...all.items, ...more.items] };
    }
    return all;
  };
  /** What is `gone` waits as well, else the tool would believe that it is here. */
  const kept = async ({ here, later, gone = [], unread = [] }: Reached) =>
    await tools.ask(tool, { call: 'kept', store, here, safe: 0, later: [...later, ...gone].map(({ at }) => at), unreadable: unread, deleted: [], done: [], ...isOlder && areas ? { areas } : {} }) !== 'broken';
  /** What could not be read and where the rest went, with what was known of that before. */
  const withMore = ({ unread = [], marks = [] }: Partial<Reached>, settled: Settled) => {
    const [all, stand] = [[...unread, ...settled.unreadable], [...new Set([...marks, ...settled.marks])]];
    return { ...all.length ? { unread: all } : {}, ...stand.length ? { marks: stand } : {} };
  };

  if (isOlder && again && reached && areas) {
    reached = withAreas(reached, areas);
    // It has to hear them before it is asked for these things.
    if (!await kept(reached)) return { how: 'broken', reached };
  }
  for (const waited of again && reached ? inTurn(reached) : []) {
    const { at } = waited;
    if (isOver()) return { how: 'over', reached };
    const said = await tools.ask(tool, { call: 'items', after: at - 1, most: 1 });
    if (said === 'broken') return { how: 'broken', reached: { ...reached!, broke: at } };
    const offer = offerFrom(said, at - 1, isOlder);
    // The numbers mean other things now, and below all of them are asked anew.
    if (offer && offer.series !== reached!.series) break;
    const [its] = (offer?.items ?? []).filter((one) => one.at === at);
    const settled = its && await settle([its]);
    if (settled === 'over' || settled === 'stop') return { how: settled, reached };
    // An answer without it, or one that is none, says nothing of it, and an area that does not take it is no matter of the others.
    const { later, gone, broke, nobodys = [], ...rest } = passed(reached!, typeof settled === 'object' ? settled.here : []);
    const still = { ...later.find((one) => one.at === at) ?? waited, no: waited.no ?? now };
    const isGone = !settled && Date.parse(now) - Date.parse(still.no) >= DAYS;
    const waits = settled === 'refused' ? [laterOf(its!)] : settled?.later.map((one): Later => still.passed ? { ...one, passed: true } : one) ?? [still];
    const noOnes = settled && settled !== 'refused' ? [...nobodys.filter((one) => one.at !== at), ...settled.nobodys] : nobodys;
    const others = (all: Later[]) => all.filter((one) => one.at !== at);
    // At the end, so that each has its turn when the time does not last for all.
    const [on, off] = isGone ? [others(later), [...others(gone), ...still.passed ? [] : [still]]] : [[...others(later), ...waits], others(gone)];
    reached = { ...rest, ...broke === undefined || broke === at ? {} : { broke }, later: on, ...off.length ? { gone: off } : {}, ...noOnes.length ? { nobodys: noOnes } : {}, ...typeof settled === 'object' ? withMore(reached!, settled) : {} };
    if (!await kept(reached)) return { how: 'broken', reached };
  }

  for (;;) {
    if (isOver()) return { how: 'over', reached };
    const after = reached?.here ?? 0;
    const offer = await gathered(after);
    if (!offer) return { how: 'broken', reached };
    const { series, upTo, last, items } = offer;
    if (reached && series !== reached.series) {
      reached = undefined;
      continue;
    }
    if (reached && upTo === after) return { how: 'done', reached: isOlder ? { ...reached, whole: true } : reached };
    const settled = await settle(items);
    // Of what goes together one part may be fine. Answer by answer all of that is noted.
    if (settled === 'refused' && isGathered) {
      isLargely = false;
      continue;
    }
    if (typeof settled === 'string') return { how: settled, reached };
    const { later, gone } = passed({ later: [...reached?.later ?? [], ...settled.later], ...reached?.gone ? { gone: reached.gone } : {} }, settled.here);
    const more = withMore(reached ?? {}, settled);
    if (later.length > MOST_LATER || (more.unread?.length ?? 0) > MOST_UNREAD) {
      if (!isGathered) return { how: 'stuck', reached };
      isLargely = false;
      continue;
    }
    const nobodys = [...reached?.nobodys ?? [], ...settled.nobodys];
    reached = { series, here: upTo, ...last === undefined ? {} : { last }, ...more, ...isOlder ? { older: isOlder } : {}, ...reached?.whole ? { whole: true } : {}, ...reached?.broke === undefined ? {} : { broke: reached.broke }, later, ...gone.length ? { gone } : {}, ...nobodys.length ? { nobodys } : {} };
    if (!await kept(reached)) return { how: 'broken', reached };
  }
}
