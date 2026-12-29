import { holdsOf, insideOf, lineOf, OLDER } from '../../../both/conversations/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';
import type { Thing } from '../../../both/line/offers.ts';
import { holdsIdNumber } from './id-numbers.ts';
import { callSum, isFile, type Piece } from './piece.ts';

const APART = '/apart';
/** The folder inside an area for what is kept apart. It has its own records, register, files and index, and is named like an area, so whatever keeps one keeps it too. No reader for agents is told of it. */
export const apartOf = (area: string) => `${area}${APART}`;
const FROM_OLDER = '/older';
/** The folder inside an area for what an older archive handed over. It has records, a register, files and a part that is kept apart, all of its own, so that it goes as a whole. What stands there refuses nothing to the area itself. */
export const olderOf = (area: string) => `${area}${FROM_OLDER}`;
export const isOlder = (area: string) => area.includes(FROM_OLDER);
/** Which folder's files are searched together with those of an area, or of what is kept apart in it. */
export const besideOf = (area: string) => area.endsWith(APART) ? apartOf(olderOf(area.slice(0, -APART.length))) : olderOf(area);
/** Where the search has a file of such a folder. Two of them may have the same name, so that of an older archive's stands behind the name of its folder. */
export const searchedIn = (area: string, file: string) => isOlder(area) ? { area: area.replace(FROM_OLDER, ''), file: `${FROM_OLDER.slice(1)}/${file}` } : { area, file };
/** Whether an older archive handed over what lies in the file that the search calls so. */
export const isBeside = (file: string) => file.startsWith(`${FROM_OLDER.slice(1)}/`);
/** The folder and the file that the search calls so. */
export const lyingIn = (area: string, file: string) => isBeside(file) ? { area: besideOf(area), file: file.slice(FROM_OLDER.length) } : { area, file };
/** The folder of an area into which this source brings. */
export const folderFor = (area: string, source: string) => source === OLDER ? olderOf(area) : area;
/** The folders in which the files lie that a piece of this one may name. */
export const holdersOf = (area: string) => area.endsWith(APART) ? [area, area.slice(0, -APART.length)] : [area];
/** The area itself, for a place stands in that. */
export const areaAround = (area: string) => area.split('/')[0]!;

type Words = Pick<Thing, 'source' | 'text'>;
type Said = Words & Pick<Thing, 'place'>;
/** The sources of conversations. A mail, a meeting or a message of Teams never goes apart by itself. */
const TALKS: ReadonlySet<string> = new Set(['t3', 'claude-code', 'codex', 'copilot']);
/** So Claude Code writes down what came back to a command that the person typed there. It stands where a message does. */
const PRINTED = /^\s*<(bash|local-command)-std(out|err)>/;
const isWork = (is: string) => is === 'command' || is === 'result';
const escaped = (text: string) => JSON.stringify(text).slice(1, -1);

/** Of what an older archive hands over, what people wrote and said. It keeps its place, whatever it says. */
const PEOPLES: ReadonlySet<unknown> = new Set(['message', 'mail', 'meeting', 'event', 'answer', 'reason', 'conversation']);
const kindOf = (text: string) => fieldsOf(fromJson(text)).kind;

/** Whether somebody said something in it, and nothing came back to a command. */
export const isMessage = ({ source, text }: Words) => {
  if (source === OLDER && PEOPLES.has(kindOf(text))) return true;
  const parts = holdsOf(source, text)?.parts ?? [];
  return parts.some(({ is }) => is === 'words') && !parts.some(({ is }) => isWork(is));
};

/** Whether the older archive kept it away from agents, or said something of that which nobody understands. */
export function wasApart({ source, text }: Words) {
  const { apart } = source === OLDER ? fieldsOf(fromJson(text)) : {};
  return apart !== undefined && apart !== false;
}
/** Whether an ID number stands in it where it goes apart: in a file, in a command or its result, or in a form that nobody knows. A message keeps its place, whatever it says. What an older archive kept away from agents goes apart too. */
export function goesApart({ source, text }: Words): boolean {
  if (source === OLDER) {
    if (wasApart({ source, text })) return true;
    const inside = insideOf(text);
    return inside ? goesApart(inside) : !PEOPLES.has(kindOf(text)) && holdsIdNumber(text);
  }
  if (!isFile(source) && !TALKS.has(source) || !holdsIdNumber(text)) return false;
  const line = isFile(source) ? undefined : lineOf(source, text);
  if (!line || line.holds.strange) return true;
  const has = (...kinds: string[]) => line.holds.parts.some(({ is }) => kinds.includes(is));
  if (!has('words')) return true;
  if (source === 't3') return false;
  if (line.said.some((one) => PRINTED.test(one.text))) return true;
  // One line may hold both, and then what was said in it does not count.
  return has('command', 'result', 'document given') && holdsIdNumber(line.said.reduce((rest, one) => rest.replace(escaped(one.text), ''), text));
}

/** The calls whose command or result this piece holds, by the ids that the agent's program gave them. */
const callsIn = ({ holds }: Pick<Piece, 'holds'>) => [...new Set((holds?.parts ?? []).flatMap(({ is, id }) => isWork(is) && id !== undefined ? [id] : []))];
export const callSumsIn = (piece: Pick<Piece, 'source' | 'place' | 'holds'>) => callsIn(piece).map((id) => callSum(piece, id));
/** Of things that come together, the calls of which something goes apart. A command and its result go together. */
export function callsApart(things: Said[]) {
  const all = new Set(things.filter(goesApart).flatMap(({ source, place, text }) => callsIn({ holds: holdsOf(source, text) }).map((id) => JSON.stringify([source, place, id]))));
  return ({ source, place, holds }: Pick<Piece, 'source' | 'place' | 'holds'>) => all.size > 0 && callsIn({ holds }).some((id) => all.has(JSON.stringify([source, place, id])));
}
