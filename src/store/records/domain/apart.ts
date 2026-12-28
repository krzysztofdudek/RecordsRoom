import { holdsOf, lineOf } from '../../../both/conversations/offers.ts';
import type { Thing } from '../../../both/line/offers.ts';
import { holdsIdNumber } from './id-numbers.ts';
import { callSum, isFile, type Piece } from './piece.ts';

const APART = '/apart';
/** The folder inside an area for what is kept apart. It has its own records, register, files and index, and is named like an area, so whatever keeps one keeps it too. No reader for agents is told of it. */
export const apartOf = (area: string) => `${area}${APART}`;
/** The area itself, for a place stands in that. */
export const areaAround = (area: string) => area.endsWith(APART) ? area.slice(0, -APART.length) : area;

type Words = Pick<Thing, 'source' | 'text'>;
type Said = Words & Pick<Thing, 'place'>;
/** The sources of conversations. A mail, a meeting or a message of Teams never goes apart by itself. */
const TALKS: ReadonlySet<string> = new Set(['t3', 'claude-code', 'codex', 'copilot']);
/** So Claude Code writes down what came back to a command that the person typed there. It stands where a message does. */
const PRINTED = /^\s*<(bash|local-command)-std(out|err)>/;
const isWork = (is: string) => is === 'command' || is === 'result';
const escaped = (text: string) => JSON.stringify(text).slice(1, -1);

/** Whether somebody said something in it, and nothing came back to a command. */
export const isMessage = ({ source, text }: Words) => {
  const parts = holdsOf(source, text)?.parts ?? [];
  return parts.some(({ is }) => is === 'words') && !parts.some(({ is }) => isWork(is));
};

/** Whether an ID number stands in it where it goes apart: in a file, in a command or its result, or in a form that nobody knows. A message keeps its place, whatever it says. */
export function goesApart({ source, text }: Words) {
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
