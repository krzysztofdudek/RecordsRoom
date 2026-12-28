import type { NotProposed, Nobodys as Told, Proposed, Proposing, WaitingThere } from '../../../both/answers/offers.ts';
import { toldAs } from '../../../both/areas/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import type { Areas, Nobodys, Reached } from '../../../both/line/offers.ts';
import type { Offered } from '../../sources/offers.ts';

const isText = (one: unknown): one is string => typeof one === 'string' && one.trim() !== '';
/** Enough of a title to know the thing by. */
const LETTERS = 200;

/** What the person reads of a thing of no known area. A project of T3 comes as its row, and has its folder in it. A file has its path for a title, and a reason how its words begin. */
export function nobodysFrom({ at, its, numbered, said, text }: Offered): Nobodys {
  const { kind, program, folder, title, computer, table, path, words } = fieldsOf(fromJson(text));
  const row = kind === 'row' && typeof words === 'string' ? fieldsOf(fieldsOf(fromJson(words)).row) : {};
  const isProject = kind === 'row' && isText(table) && /(^|_)projects$/.test(table);
  const [where, called] = [[folder, row.workspace_root].find(isText), [title, row.title, path, kind === 'reason' ? words : undefined].find(isText)];
  return {
    at, id: its, version: numbered, kind: isProject ? 'project' : String(kind), ...isText(program) ? { program } : isProject ? { program: 'T3 Code' } : {},
    ...where === undefined ? {} : { folder: where.toWellFormed() }, ...called === undefined ? {} : { title: called.slice(0, LETTERS).toWellFormed() }, ...isText(computer) ? { computer } : {}, ...said === undefined ? {} : { said },
  };
}

/** `whose`: what the person said, as the store tells it, and `proposed` what an agent proposed last. */
type State = { reached: Record<string, Reached>; whose?: Areas; proposed?: { at: string; areas: Areas } };
type One = Nobodys & { group?: number; stays?: true };

/** All that waits, and what stays behind, each thing once with its newest version, and two of different kinds with one id both. A group keeps its number as long as nothing before it goes. */
function standing({ reached, whose = {} }: State): One[] {
  const all = Object.values(reached).flatMap(({ nobodys = [] }) => nobodys).toSorted((a, b) => a.at - b.at);
  const newest = new Map(all.map((one) => [JSON.stringify([one.id, one.kind]), one]));
  const groups = new Map<string, number>();
  return [...newest.values()].flatMap((one): One[] => {
    const said = Object.hasOwn(whose, one.id) ? whose[one.id] : undefined;
    // It has its area, and comes in soon.
    if (typeof said === 'string') return [];
    if (said === null) return [{ ...one, stays: true }];
    const its = JSON.stringify([one.kind, one.folder, one.program]);
    const group = groups.get(its) ?? groups.size + 1;
    groups.set(its, group);
    return [{ ...one, group }];
  });
}
/** Whether more than one thing has the id of this one. The person's word goes by the id, and would count for each of them. */
const isShared = (all: One[], { id }: One) => all.filter((one) => one.id === id).length > 1;
const outside = (text: string) => ({ outside: text });

/** What somebody hears of it: all, or without a folder, a title and a computer. */
export function waitingIn(state: State, called: string[], homes: readonly string[], isWhole: boolean): WaitingThere {
  const things = standing(state).toSorted((a, b) => (a.group ?? Infinity) - (b.group ?? Infinity) || ((a.said ?? '') < (b.said ?? '') ? -1 : 1));
  const { proposed, whose = {} } = state;
  const ids = new Set(things.filter((one) => !isShared(things, one)).map(({ id }) => id));
  const open = new Map(Object.entries(proposed?.areas ?? {}).filter(([id, area]) => ids.has(id) && !(Object.hasOwn(whose, id) && whose[id] === area)));
  return {
    called, ...proposed && open.size ? { proposed: { at: proposed.at, areas: Object.fromEntries(open) } } : {},
    things: things.map(({ id, kind, program, said, group, stays, folder, title, computer }): Told => ({
      id: outside(id), kind, ...program === undefined ? {} : { program: outside(program) }, ...said === undefined ? {} : { said }, ...group === undefined ? {} : { group }, ...stays ? { stays } : {}, ...open.has(id) ? { to: open.get(id)! } : {},
      ...isWhole ? { ...folder === undefined ? {} : { folder: outside(toldAs(folder, homes)) }, ...title === undefined ? {} : { title: outside(title) }, ...computer === undefined ? {} : { computer: outside(computer) } } : {},
    })),
  };
}

/** The areas that these lines propose, or the first line that cannot be taken. A line for an id counts before the one of its group. `mayBring`: whether this computer brings into that area what an older archive has. */
export function proposalFrom(state: State, lines: readonly Proposing[], mayBring: (area: string) => boolean): { areas: Areas; said: Proposed } | { said: { not: NotProposed } } {
  const all = standing(state);
  const seen = new Set<string>();
  const [ofGroups, ofIds] = [new Map<string, string | null>(), new Map<string, string | null>()];
  for (const one of lines) {
    const { line, area } = one;
    const not = (why: NotProposed['why'], what: string) => ({ said: { not: { line, why, what } } });
    const name = 'id' in one ? one.id : `group ${one.group}`;
    const [mine, isKnown] = 'id' in one ? [ofIds, all.filter(({ id }) => id === one.id)] : [ofGroups, all.filter(({ group }) => group === one.group)];
    if (!isKnown.length) return 'id' in one ? not('id', one.id) : not('group', `${one.group}`);
    const shared = isKnown.find((its) => isShared(all, its));
    if (shared) return not('shared', shared.id);
    const sign = JSON.stringify('id' in one ? [one.id] : one.group);
    if (seen.has(sign)) return not('twice', name);
    seen.add(sign);
    if (area !== null && !mayBring(area)) return not('area', area);
    for (const { id } of isKnown) mine.set(id, area);
  }
  const areas = Object.fromEntries([...ofGroups, ...ofIds]);
  const each: Record<string, number> = {};
  for (const area of Object.values(areas)) if (area !== null) each[area] = (each[area] ?? 0) + 1;
  return { areas, said: { proposed: { areas: each, stay: Object.values(areas).filter((one) => one === null).length, of: all.length } } };
}
