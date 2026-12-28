import { mayBring, type Cards } from '../../../both/areas/offers.ts';
import { MOST_THINGS, type FilePart, type Heard, type Reached, type Thing } from '../../../both/line/offers.ts';
import { bytesFrom, offerFrom, type NotOffered, type Offered, type SourceTools } from '../../sources/offers.ts';
import { AROUND, fits } from '../domain/delivery.ts';
import { sendFile } from './send-files.ts';
import type { Seen } from './whose-is-it.ts';

/** Of a tool from which the store cannot take so many things, nothing more is asked. Something is wrong then that somebody has to mend. */
const MOST_LATER = 1000;

/** `store` is a sign that tells one store from another. */
type Ports = { tools: Pick<SourceTools, 'ask'>; seen(): Promise<Seen>; here: string; store: string; send(things: Thing[]): Promise<Heard>; say(part: FilePart): Promise<Heard>; isOver(): boolean };
/** `done`: it has no more. `over`: the time was over before. `stop`: the store takes no more in this look. `broken`: it did not answer, or not in our form. `stuck`: too much of it waits. */
type How = 'done' | 'over' | 'stop' | 'broken' | 'stuck';
type Ready = { one: Offered; thing: Thing; size: number };
type Settled = { later: Reached['later']; unreadable: number[] };

/** Whose a thing is that a tool offers: the area that it names, else the only one whose card has this computer bring such things. */
function areaFor({ cards, unread }: Cards, here: string, { area, source }: Offered) {
  const all = cards.map(({ name }) => name).filter((name) => mayBring(cards, here, name, source));
  if (area !== undefined) return all.includes(area) ? area : undefined;
  return all.length === 1 && !unread.length ? all[0] : undefined;
}

function* groupsOf(ready: Ready[]) {
  let group: Ready[] = [];
  for (const one of ready) {
    if (!fits(group, [one])) {
      yield group;
      group = [];
    }
    group.push(one);
  }
  if (group.length) yield group;
}

/** Brings what a tool offers behind the number that was reached. The tool keeps its things itself, so no copy of them is made here. `again`: what the store could not take before is tried once more. */
export async function takeOffered({ tools, seen, here, store, send, say, isOver }: Ports, tool: string, before: Reached | undefined, again: boolean): Promise<{ how: How; reached: Reached | undefined }> {
  let reached = before;

  const deliver = async (group: Ready[], settled: Settled, hasFiles = false): Promise<'over' | 'stop' | undefined> => {
    const heard = await send(group.map(({ thing }) => thing));
    if (heard.said !== 'taken') {
      if (heard.said !== 'failed' && heard.said !== 'too-long' && heard.said !== 'no-message') return 'stop';
      const [{ one, thing }] = group as [Ready];
      if (group.length === 1) {
        if (heard.said === 'failed') settled.later.push({ at: one.at, area: thing.area });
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
    for (const [n, { said, area }] of heard.things.entries()) {
      const { one, thing } = group[n]!;
      if (said === 'here') continue;
      if (said === 'unreadable') {
        settled.unreadable.push(one.at);
        continue;
      }
      if (said === 'no-file' && !hasFiles) {
        const how = await sendAll(one, area ?? thing.area);
        const after = how === 'sent' ? await deliver([group[n]!], settled, true) : how;
        if (after === 'over' || after === 'stop') return after;
        if (how === 'sent') continue;
      }
      settled.later.push({ at: one.at, area: thing.area });
    }
    return undefined;
  };
  const sendAll = async ({ from, its, numbered, source, files }: Offered, area: string) => {
    for (const { name, sum, size } of files) {
      const how = await sendFile({ mayGo: async () => (await seen()).stand, say, isOver }, { area, source, sum, size }, async (after) => bytesFrom(await tools.ask(tool, { call: 'file', from, id: its, version: numbered, name, after })));
      if (how !== 'sent') return how;
    }
    return 'sent';
  };

  const settle = async (items: (Offered | NotOffered)[]): Promise<Settled | 'over' | 'stop'> => {
    const { cards } = await seen();
    const settled: Settled = { later: [], unreadable: [] };
    const ready: Ready[] = [];
    for (const one of items) {
      const later = { at: one.at, ...one.area === undefined ? {} : { area: one.area } };
      if ('not' in one) {
        if (one.not === 'later') settled.later.push(later);
        else settled.unreadable.push(one.at);
        continue;
      }
      const area = areaFor(cards, here, one);
      if (area === undefined) {
        settled.later.push(later);
        continue;
      }
      const { source, place, id, numbered, said, names, text } = one;
      const files = one.files.map(({ name, sum, size }) => ({ of: name, sum, size }));
      // What the tool says of the area holds for this thing, wherever others of its chat stand.
      const thing: Thing = { area, source, place, id, version: `${numbered}`, ...said === undefined ? {} : { said }, ...names.length ? { names } : {}, ...one.area === undefined ? {} : { moved: true }, ...files.length ? { files } : {}, text };
      ready.push({ one, thing, size: 2 * Buffer.byteLength(text) + AROUND + JSON.stringify([names, files]).length });
    }
    for (const group of groupsOf(ready)) {
      const how = await deliver(group, settled);
      if (how) return how;
    }
    return settled;
  };
  const kept = async ({ here, later }: Reached, unreadable: number[]) =>
    await tools.ask(tool, { call: 'kept', store, here, safe: 0, later: later.map(({ at }) => at), unreadable, deleted: [], done: [] }) !== 'broken';

  for (const { at } of again && reached ? reached.later : []) {
    if (isOver()) return { how: 'over', reached };
    const offer = offerFrom(await tools.ask(tool, { call: 'items', after: at - 1, most: 1 }), at - 1);
    if (!offer) return { how: 'broken', reached };
    // The numbers mean other things now, and below all of them are asked anew.
    if (offer.series !== reached!.series) break;
    const settled = await settle(offer.items.filter((one) => one.at === at));
    if (typeof settled === 'string') return { how: settled, reached };
    // At the end, so that each has its turn when the time does not last for all.
    reached = { ...reached!, later: [...reached!.later.filter((one) => one.at !== at), ...settled.later] };
    if (!await kept(reached, settled.unreadable)) return { how: 'broken', reached };
  }

  for (;;) {
    if (isOver()) return { how: 'over', reached };
    const after = reached?.here ?? 0;
    const offer = offerFrom(await tools.ask(tool, { call: 'items', after, most: MOST_THINGS }), after);
    if (!offer) return { how: 'broken', reached };
    const { series, upTo, items } = offer;
    if (reached && series !== reached.series) {
      reached = undefined;
      continue;
    }
    if (reached && upTo === after) return { how: 'done', reached };
    const settled = await settle(items);
    if (typeof settled === 'string') return { how: settled, reached };
    const later = [...reached?.later ?? [], ...settled.later];
    if (later.length > MOST_LATER) return { how: 'stuck', reached };
    reached = { series, here: upTo, later };
    if (!await kept(reached, settled.unreadable)) return { how: 'broken', reached };
  }
}
