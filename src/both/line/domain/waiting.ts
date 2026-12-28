import type { Who } from '../../conversations/offers.ts';
import { fieldsOf, fromJson } from '../../json.ts';

/** Why nobody knows whose a conversation is, in the words of `Staying`. */
const WHY = ['claimed', 'unsure', 'gone', 'no-area', 'no-folder'] as const;
const BY = ['an agent', 'a program'] as const satisfies Who[];
/**
 * A conversation that waits on its computer until the person says whose it is, or that they left there at that moment. `id` stands for what
 * a word of theirs is noted for: the `conversation`, or a file that it names. `of`: such a one, of this area, waits for the sake of this `file`.
 * `folder` is the one in which it began, or in which the file lies, and `place` the nearest one above it that still stands, all as a person reads them. `clients`: their cards name
 * that folder, and it goes to nobody else. `claims`: the areas of the cards that claim it, and it goes to one of these. `at` is its first moment, `program` the agent's, and `words` the first ones that the person said in it, or that somebody else did, as `by` says.
 */
export type Waits = { id: string; conversation: string; why?: typeof WHY[number]; folder?: string; place?: string; at?: string; program: string; words: string; by?: typeof BY[number]; of?: string; file?: string; clients?: string[]; claims?: string[]; left?: string };
/**
 * What the taker of a computer tells the person of all that. `into`: the areas for which the store lets it bring conversations. `moved`: so many more went from one
 * project to another, and nobody can settle these yet. `isPart`: it has not read all that is on this computer. `isNew`: it cannot tell yet, for it has just started or a card has just changed.
 */
export type WhatWaits = { waits: Waits[]; into: string[]; moved: number; isPart?: true } | { isNew: true };
/** What came of a word of the person. `not shown`: the taker did not show them all since its start. `many folders`: an area may get one alone. `a client's`: the card of a client names the folder, or two cards claim it, and this is another area. `not let`: the store does not let this computer bring there. */
const SETTLED = ['noted', 'not shown', 'many folders', "a client's", 'not let', 'full'] as const;
export type Settled = typeof SETTLED[number];
/** What the person says of these, by their ids: into which area they go, and without one that they stay for good. */
export type Settles = { ids: string[]; area?: string };

const isText = (one: unknown): one is string => typeof one === 'string';
const textsIn = (all: unknown) => Array.isArray(all) ? all.filter(isText) : [];

export function waitsFrom(text: string): WhatWaits | undefined {
  const { waits, into, moved, isPart, isNew } = fieldsOf(fromJson(text));
  if (isNew === true) return { isNew };
  if (!Array.isArray(waits) || typeof moved !== 'number') return undefined;
  const all = waits.flatMap((one): Waits[] => {
    const { id, conversation, why, folder, place, at, program, words, by, of, file, clients, claims, left } = fieldsOf(one);
    const [known, who] = [WHY.find((its) => its === why), BY.find((its) => its === by)];
    return isText(id) && isText(conversation) && isText(program) && isText(words)
      ? [{ id, conversation, program, words, ...known ? { why: known } : {}, ...isText(folder) ? { folder } : {}, ...isText(place) ? { place } : {}, ...isText(at) ? { at } : {}, ...who ? { by: who } : {}, ...isText(of) ? { of } : {}, ...isText(file) ? { file } : {}, ...Array.isArray(clients) ? { clients: textsIn(clients) } : {}, ...Array.isArray(claims) ? { claims: textsIn(claims) } : {}, ...isText(left) ? { left } : {} }] : [];
  });
  // One that is left out would be one that nobody hears of.
  return all.length < waits.length ? undefined : { waits: all, into: textsIn(into), moved, ...isPart === true ? { isPart } : {} };
}
export function settledFrom(text: string): Settled | undefined {
  const { settled } = fieldsOf(fromJson(text));
  return SETTLED.find((one) => one === settled);
}
/** What somebody wants of the collections of a computer. `names` are those of the conversation that asks, and `isPerson` says that the person typed it in a terminal of their own. */
export type CollectionsAsked = { does: 'list' | 'add' | 'rename' | 'rest' | 'proposals' | 'yes'; names: string[]; isPerson: boolean; name?: string; to?: string; folder?: string; area?: string; files?: number; all?: true };
const DOES = ['list', 'add', 'rename', 'rest', 'proposals', 'yes'] as const;
function collectionsAsked(one: unknown): CollectionsAsked | undefined {
  const { does, names, isPerson, name, to, folder, area, files, all } = fieldsOf(one);
  const found = DOES.find((word) => word === does);
  return found && { does: found, names: textsIn(names), isPerson: isPerson === true, ...isText(name) ? { name } : {}, ...isText(to) ? { to } : {}, ...isText(folder) ? { folder } : {}, ...isText(area) ? { area } : {}, ...typeof files === 'number' ? { files } : {}, ...all === true ? { all } : {} };
}
/** What the taker says to that, or nothing when it is no answer. */
export function collectionsFromTaker(text: string): { came: 'done' | 'not-done'; lines: string[] } | undefined {
  const { came, lines } = fieldsOf(fromJson(text));
  return (came === 'done' || came === 'not-done') && Array.isArray(lines) ? { came, lines: textsIn(lines) } : undefined;
}
/** What `records` asks the taker of its computer: whose the conversation with these names is, what waits, or that this is settled, and of an older archive there what waits or to take these `lines` of a proposal. */
export type Asked = { names: string[] } | { waits: true } | { settles: Settles } | { older: 'waits'; isWhole: boolean } | { older: 'proposes'; lines: unknown[] } | { collections: CollectionsAsked };
export function askedFrom(text: string): Asked {
  const said = fromJson(text);
  const { waits, settles, older, isWhole, lines, collections } = fieldsOf(said);
  const asked = collectionsAsked(collections);
  if (asked) return { collections: asked };
  if (older === 'waits') return { older, isWhole: isWhole === true };
  if (older === 'proposes' && Array.isArray(lines)) return { older, lines };
  const { ids, area } = fieldsOf(settles);
  return waits === true ? { waits } : Array.isArray(ids) ? { settles: { ids: area === undefined || isText(area) ? textsIn(ids) : [], ...isText(area) ? { area } : {} } } : { names: textsIn(said) };
}
