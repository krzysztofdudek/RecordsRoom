import type { Areas, Nobodys, Outside, Proposed, Proposing, WaitingThere } from '../../../both/answers/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import { areasOf } from '../../../both/line/offers.ts';

const isText = (one: unknown): one is string => typeof one === 'string' && one !== '';
const isCount = (one: unknown): one is number => typeof one === 'number' && Number.isSafeInteger(one) && one >= 0;
/** Whether these are wrapped words. They stay so. */
const isOutside = (one: unknown): one is Outside => Object.keys(fieldsOf(one)).join() === 'outside' && Object.values(fieldsOf(one)).every((words) => typeof words === 'string');

/** What the taker says of the things that wait, or nothing when that is no answer: one of another release says something else. */
export function waitingFrom(said: unknown): WaitingThere | { isNew: true } | undefined {
  const { called, things, proposed, isNew } = fieldsOf(said);
  if (isNew === true) return { isNew };
  if (!Array.isArray(called) || !called.every(isText) || !Array.isArray(things)) return undefined;
  const all = things.map(fieldsOf).flatMap(({ id, kind, said, group, stays, to, ...more }): Nobodys[] => {
    const words = (['program', 'folder', 'title', 'computer'] as const).flatMap((name) => { const one = more[name]; return isOutside(one) ? [[name, one]] : []; });
    return isOutside(id) && isText(kind) ? [{ id, kind, ...isText(said) ? { said } : {}, ...isCount(group) ? { group } : {}, ...stays === true ? { stays } : {}, ...to === null || isText(to) ? { to } : {}, ...Object.fromEntries(words) as Partial<Nobodys> }] : [];
  });
  const { at, areas } = fieldsOf(proposed);
  const those: Areas | undefined = areasOf(areas);
  return all.length === things.length ? { called, things: all, ...isText(at) && those ? { proposed: { at, areas: those } } : {} } : undefined;
}

/** What the taker says to a proposal. */
export function proposedFrom(said: unknown): Proposed | { isNew: true } | undefined {
  const { proposed, not, isNew } = fieldsOf(said);
  if (isNew === true) return { isNew };
  const [{ areas, stay, of }, { line, why, what }] = [fieldsOf(proposed), fieldsOf(not)];
  if (isCount(line)) return why === 'group' || why === 'id' || why === 'twice' || why === 'shared' || why === 'area' ? { not: { line, why, ...isText(what) ? { what } : {} } } : undefined;
  const each = Object.entries(fieldsOf(areas));
  return isCount(stay) && isCount(of) && each.every(([, n]) => isCount(n)) ? { proposed: { areas: Object.fromEntries(each) as Record<string, number>, stay, of } } : undefined;
}

/** The lines of a proposal, or the number of the first one that is none. */
export function linesFrom(text: string): Proposing[] | { not: number } {
  const all: Proposing[] = [];
  for (const [n, one] of text.split('\n').entries()) {
    if (!one.trim()) continue;
    const { group, id, area, leave, ...more } = fieldsOf(fromJson(one));
    const isOne = (group === undefined) !== (id === undefined) && (isText(area) && leave === undefined || leave === true && area === undefined);
    const where = isText(area) ? area : null;
    if (!isOne || Object.keys(more).length || id !== undefined && !isText(id) || group !== undefined && !isCount(group)) return { not: n + 1 };
    all.push({ line: n + 1, area: where, ...isText(id) ? { id } : { group: group as number } });
  }
  return all;
}
