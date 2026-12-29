import { mayBring } from '../../../both/areas/offers.ts';
import type { Desk, Heard, Thing } from '../../../both/line/offers.ts';
import { answersFrom, endedAs, type DeskAnswer, type DeskAnswers, type SourceFrontDesk } from '../../sources/offers.ts';
import { AROUND, fits } from '../domain/delivery.ts';
import type { Seen } from './whose-is-it.ts';

const DAY = 24 * 60 * 60_000;
/** Before anything that Front Desk has. */
const FIRST = '2000-01-01T00:00:00Z';
/** So long an answer that has not ended is remembered, for one that is taken back before its agent had it comes with its name alone. */
const OPEN = 7 * DAY;

/** `sent`: by its mark, what of each answer went to the store last since this start and is there, so that it does not go again each minute. */
type Ports = { now: string; desk: SourceFrontDesk; seen(): Promise<Seen>; here: string; send(things: Thing[]): Promise<Heard>; isOver(): boolean; sent: Map<string, string> };

/** Whose an answer is: the area that Front Desk names, when the card of that one has this computer bring answers. Where it names none, as an older desk does for words to the coordinator, only a computer with a single card has one. */
function areaFor({ cards: { cards, unread }, isTaken, rest }: Seen, mine: string[], area: string | undefined) {
  const its = area === undefined ? cards.length === 1 && !unread.length ? mine[0] : mine.find((name) => name === rest) : mine.find((name) => name === area);
  return its !== undefined && isTaken(its, 'front-desk') ? its : undefined;
}

/** Brings the answers of Front Desk that came or ended since the last time, for the areas whose cards give them to this computer. `cards`: their sum, for under other cards all are asked anew. `stop`: the store takes no more in this look. `told`: what was heard of the desk, and nothing when it was not asked or did not say. `waits`: so many words to the coordinator stay here, for nobody can tell their area. */
export async function takeAnswers({ now, desk, seen, here, send, isOver, sent }: Ports, cards: string, before: Desk | undefined): Promise<{ desk: Desk | undefined; told?: { unread: number; refused?: true; waits?: number }; stop: boolean }> {
  const look = await seen();
  const mine = look.cards.cards.map(({ name }) => name).filter((name) => mayBring(look.cards.cards, here, name, 'front-desk'));
  const nothing = { desk: before, stop: false };
  if (!look.stand) return nothing;
  if (!mine.some((name) => look.isTaken(name, 'front-desk'))) return { ...nothing, ...mine.length ? {} : { told: { unread: 0 } } };
  const under = JSON.stringify([cards, mine.filter((name) => look.isTaken(name, 'front-desk'))]);
  const since = before && before.cards === under ? before.since : FIRST;
  const ask = async (from: string): Promise<'missing' | 'silent' | 'refused' | 'strange' | DeskAnswers> => {
    const said = await desk.answers(from);
    return said === 'missing' || said === 'silent' || said === 'refused' ? said as 'missing' | 'silent' | 'refused' : answersFrom(said) ?? 'strange';
  };
  let from = since;
  let said = await ask(from);
  // The desk went back to a copy, and an old answer does not come again by itself.
  if (typeof said !== 'string' && said.wentBack !== undefined && said.wentBack !== before?.wentBack && since !== FIRST) {
    from = FIRST;
    said = await ask(from);
  }
  if (said === 'strange') return { ...nothing, told: { unread: 1 } };
  if (said === 'refused') return { ...nothing, told: { unread: 0, refused: true } };
  if (said === 'missing') return { ...nothing, told: { unread: 0 } };
  if (said === 'silent') return nothing;

  const open = { ...before?.open };
  const all: (DeskAnswer & { area: string })[] = [];
  let waits = 0;
  for (const one of said.answers) {
    const area = areaFor(look, mine, one.area);
    if (area !== undefined) all.push({ ...one, area });
    else if (one.area === undefined) waits += 1;
  }
  for (const { id, ended } of said.stubs) {
    const kept = open[id];
    const area = kept && areaFor(look, mine, kept.area);
    if (kept && area !== undefined) all.push({ id, place: kept.place, at: kept.at, area, ...kept.project === undefined ? {} : { project: kept.project }, ...endedAs(kept.text, ended), isOpen: false });
  }

  let [unread, isAll, stop] = [said.unread, !waits, false];
  const keyOf = ({ area, version, text }: DeskAnswer & { area: string }) => JSON.stringify([area, version, text]);
  const waiting = all.filter((one) => sent.get(one.id) !== keyOf(one)).map((one) => ({ one, size: 2 * Buffer.byteLength(one.text) + AROUND }));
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
      if (word === 'here') sent.set(group[n]!.id, keyOf(group[n]!));
      else if (word === 'unreadable') unread += 1;
      else isAll = false;
    }
  }

  for (const one of all) {
    const { id, place, at, area, project, text, isOpen } = one;
    if (isOpen) open[id] = { place, at, area, ...project === undefined ? {} : { project }, text };
    // An end is forgotten only once it is there, or it would be lost with a delivery that failed.
    else if (sent.get(id) === keyOf(one)) delete open[id];
  }
  for (const [id, { at }] of Object.entries(open)) if (Date.parse(now) - Date.parse(at) >= OPEN) delete open[id];
  // A day back, for the clock of the desk and of this computer are two.
  const next = isAll && !unread ? new Date(Date.parse(now) - DAY).toISOString() : from;
  return { desk: { since: next, cards: under, ...said.wentBack === undefined ? {} : { wentBack: said.wentBack }, ...Object.keys(open).length ? { open } : {} }, told: { unread, ...waits ? { waits } : {} }, stop };
}
