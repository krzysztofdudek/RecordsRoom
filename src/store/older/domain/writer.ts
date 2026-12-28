import { lineOf, type Said, type Who } from '../../../both/conversations/offers.ts';
import { fieldsOf, fromJson } from '../../../both/json.ts';

/** By what the lists call whoever wrote something. An older archive tells three ways of saying apart, and here all of them are one. */
const PERSONS: ReadonlySet<unknown> = new Set(['typed', 'pasted', 'spoken']);
const WORDS: ReadonlySet<unknown> = new Set([...PERSONS, 'answering', 'an agent', 'a program', 'another person', 'nobody']);
const GUESS = 'guess';
const isPersons = (who: string) => PERSONS.has(who) || who === 'answering' || who === GUESS;
/** From a word of the person's to somebody else's. For that the person has to agree to the reason. */
export const isTakenAway = (theirs: string, ours: string) => isPersons(theirs) && !isPersons(ours);

/** Whose a line is in which several wrote: the person quotes an agent, and an agent asks in the box that the person answers. */
const FIRST: readonly [Who, string][] = [['the person, typed or pasted', 'typed'], ['the person, answering', 'answering'], ['another person', 'another person'], ['a program', 'a program'], ['an agent', 'an agent']];
const readFrom = (said: readonly Said[]) => FIRST.find(([who]) => said.some((one) => one.who === who))?.[1];

type Fields = Record<string, unknown>;
/** What the older archive took it for. The person by a guess is none of the others. */
const notedIn = ({ who, who_by: by }: Fields) => typeof who !== 'string' || !WORDS.has(who) ? undefined : by === 'guess' && isPersons(who) ? GUESS : who;

const ITSELF = 'it says so itself';
/** In a mail, a message and a line of a meeting the fields say it. */
function told({ self, person }: Fields, own: string) {
  if (self === true) return own;
  return typeof person === 'string' && person !== '' ? 'another person' : undefined;
}

/** `theirs`: what the older archive took it for. `unchecked`: nothing here says who it was, so `ours` only repeats that. It names the program that wrote the line, or the kind of the thing. */
export type Writer = { theirs?: string; ours: string; why?: string; unchecked?: string };

function whyIn({ words }: Fields, theirs: string | undefined, { said, copied }: { said: readonly Said[]; copied?: true }) {
  if (theirs === GUESS) return 'the older archive only guessed';
  if (typeof words === 'string' && fieldsOf(fieldsOf(fromJson(words)).attachment).type === 'queued_command') return 'said while the agent worked';
  if (new Set(said.map(({ who }) => who)).size > 1) return 'a comment on a quotation';
  return copied ? 'a copy from another thread' : ITSELF;
}

/** Who wrote a thing, and of a meeting who spoke each of its lines. Nothing for a thing that nobody wrote, such as what a tool printed. */
export function writersOf(source: string, text: string): Writer[] {
  const thing = fieldsOf(fromJson(text));
  const { kind, program, lines } = thing;
  const writer = (one: Fields, of: string, read: string | undefined, why?: string): Writer => {
    const theirs = notedIn(one);
    if (read === undefined) return { theirs, ours: theirs ?? 'nobody', unchecked: of };
    return { theirs, ours: theirs !== undefined && PERSONS.has(theirs) && PERSONS.has(read) ? theirs : read, why };
  };
  if (kind === 'meeting') return (Array.isArray(lines) ? lines : []).map(fieldsOf).map((one) => writer(one, kind, told(one, 'spoken'), ITSELF));
  if (kind === 'mail' || kind === 'message' || kind === 'answer') return [writer(thing, kind, told(thing, kind === 'answer' ? 'answering' : 'typed'), ITSELF)];
  if (thing.who === undefined) return [];
  const line = lineOf(source, text);
  return [writer(thing, typeof program === 'string' ? program.replaceAll('|', ' ') : String(kind), line && readFrom(line.said), line && whyIn(thing, notedIn(thing), line))];
}
