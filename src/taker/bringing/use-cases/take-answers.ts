import { mayBring } from '../../../both/areas/offers.ts';
import type { Desk, Heard, Thing } from '../../../both/line/offers.ts';
import { answersFrom, endedAs, type DeskAnswer, type SourceFrontDesk } from '../../sources/offers.ts';
import { AROUND, fits } from '../domain/delivery.ts';
import type { Seen } from './whose-is-it.ts';

const DAY = 24 * 60 * 60_000;
/** Before anything that Front Desk has. */
const FIRST = '2000-01-01T00:00:00Z';
/** So long an answer that has not ended is remembered, for one that is taken back before its agent had it comes with its name alone. */
const OPEN = 7 * DAY;

/** `sent`: what went to the store since this start and is there, so that it does not go again each minute. */
type Ports = { now: string; desk: SourceFrontDesk; seen(): Promise<Seen>; here: string; send(things: Thing[]): Promise<Heard>; isOver(): boolean; sent: Set<string> };

/** Whose an answer is: the area that Front Desk names, when the card of that one has this computer bring answers. Words to the coordinator name none, so they are that of the only such card. */
function areaFor({ cards: { cards, unread }, isTaken }: Seen, mine: string[], area: string | undefined) {
  const isAlone = mine.length === 1 && !unread.length && !cards.some(({ isGone }) => isGone);
  const its = area === undefined ? isAlone ? mine[0] : undefined : mine.find((name) => name === area);
  return its !== undefined && isTaken(its, 'front-desk') ? its : undefined;
}

/** Brings the answers of Front Desk that came or ended since the last time, for the areas whose cards give them to this computer. `cards`: their sum, for under other cards all are asked anew. `stop`: the store takes no more in this look. */
export async function takeAnswers({ now, desk, seen, here, send, isOver, sent }: Ports, cards: string, before: Desk | undefined): Promise<{ desk: Desk | undefined; unread: number; stop: boolean }> {
  const look = await seen();
  const mine = look.cards.cards.map(({ name }) => name).filter((name) => mayBring(look.cards.cards, here, name, 'front-desk'));
  const nothing = { desk: before, unread: 0, stop: false };
  if (!look.stand || !mine.some((name) => look.isTaken(name, 'front-desk'))) return nothing;
  const under = JSON.stringify([cards, mine.filter((name) => look.isTaken(name, 'front-desk'))]);
  const since = before && before.cards === under ? before.since : FIRST;
  const ask = async (from: string) => {
    const said = await desk.answers(from);
    return said === 'missing' || said === 'silent' ? said : answersFrom(said) ?? 'strange';
  };
  let said = await ask(since);
  // The desk went back to a copy, and an old answer does not come again by itself.
  if (typeof said !== 'string' && said.wentBack !== undefined && said.wentBack !== before?.wentBack && since !== FIRST) said = await ask(FIRST);
  if (said === 'strange') return { ...nothing, unread: 1 };
  if (typeof said === 'string') return nothing;

  const open = { ...before?.open };
  const all: (DeskAnswer & { area: string })[] = [];
  for (const one of said.answers) {
    const area = areaFor(look, mine, one.area);
    if (area !== undefined) all.push({ ...one, area });
  }
  for (const { id, ended } of said.stubs) {
    const kept = open[id];
    const area = kept && areaFor(look, mine, kept.area);
    if (kept && area !== undefined) all.push({ id, place: kept.place, at: kept.at, area, ...kept.project === undefined ? {} : { project: kept.project }, ...endedAs(kept.text, ended), isOpen: false });
  }

  let [unread, isAll, stop] = [said.unread, true, false];
  const keyOf = ({ area, version, text }: DeskAnswer & { area: string }) => JSON.stringify([area, version, text]);
  const waiting = all.filter((one) => !sent.has(keyOf(one))).map((one) => ({ one, size: 2 * Buffer.byteLength(one.text) + AROUND }));
  while (waiting.length && !stop) {
    let count = 1;
    while (count < waiting.length && fits(waiting.slice(0, count), [waiting[count]!])) count += 1;
    // A card came or went since this look began. The next one asks again whose these are.
    if (isOver() || !(await seen()).stand) {
      isAll = false;
      break;
    }
    const group = waiting.splice(0, count).map(({ one }) => one);
    const heard = await send(group.map(({ area, place, id, version, at, project, text }): Thing => ({ area, source: 'front-desk', place, id, version, said: at, ...project === undefined ? {} : { project }, text })));
    if (heard.said !== 'taken') {
      isAll = false;
      stop = heard.said !== 'failed' && heard.said !== 'too-long' && heard.said !== 'no-message';
      continue;
    }
    for (const [n, { said: word }] of heard.things.entries()) {
      if (word === 'here') sent.add(keyOf(group[n]!));
      else if (word === 'unreadable') unread += 1;
      else isAll = false;
    }
  }

  for (const { id, place, at, area, project, text, isOpen } of all) {
    if (isOpen && Date.parse(now) - Date.parse(at) < OPEN) open[id] = { place, at, area, ...project === undefined ? {} : { project }, text };
    else delete open[id];
  }
  for (const [id, { at }] of Object.entries(open)) if (Date.parse(now) - Date.parse(at) >= OPEN) delete open[id];
  // A day back, for the clock of the desk and of this computer are two.
  const next = isAll && !unread ? new Date(Date.parse(now) - DAY).toISOString() : since;
  return { desk: { since: next, cards: under, ...said.wentBack === undefined ? {} : { wentBack: said.wentBack }, ...Object.keys(open).length ? { open } : {} }, unread, stop };
}
