import { isWhom } from '../../../both/conversations/offers.ts';
import { fieldsOf } from '../../../both/json.ts';
import { beginningOf } from '../../../both/time/offers.ts';
import { aboutWord } from './entry.ts';
import { endingsOf } from './endings.ts';
import type { Term } from './excerpt.ts';
import { formsOf } from './forms.ts';
import { wordsOfAll } from './language.ts';
import { askedWith } from './meaning.ts';
import { askedParts, inRows, isEverywhere, isPicture, partsOf, placed, stemOf, termOf } from './words.ts';

/** Each of these has to stand, in one of its ways, the first of which is the word as it was asked for. */
export type Query = Term[][];
/** What a filter lets through. `from` is within, `to` is not. */
export type Sieve = { about: string[]; from?: number; to?: number };
/** `little`: words of a longer wording that stand in nearly every text, so nobody looks for them. */
export type Asked = { little: string[]; words: { said: string; query: Query }[]; filters: Map<string, Sieve>; said: Record<string, string>; limit: number };
/** Where and on which day somebody asks. Without a time of its own a day is theirs. */
export type When = { zone: string; day: string };
export type Refused = { refused: 'no words' | 'too many words' | 'no such filter' | 'no such value' | 'no such limit'; about?: string };

const LIMIT = 8;
const MOST_RESULTS = 50;
/** More words are a page and no question, and would keep the reader busy for seconds. */
const MOST_WORDS = 50;
/** A longer word has no other forms, and to look for them takes seconds. */
const LONGEST = 60;

/** v2 is 2 as well. */
const VERSION = /^v\d+$/;
/** The first is the word as it was asked for. */
export function waysOf(part: string, written: string): Term[] {
  if (isPicture(part)) return [{ words: [termOf(part)] }];
  const own = stemOf(part);
  const whole = (one: string): Term => ({ words: [one] });
  const beginning = (one: string): Term => ({ words: [one], start: true });
  if (part.length > LONGEST || !/\p{L}/u.test(part)) return [whole(own), beginning(own)];
  const { stems, beginnings } = endingsOf(written);
  // Too many others begin with a word like these: man, manual.
  const isOne = isEverywhere(own);
  const others = new Set([...formsOf(written), ...stems, ...VERSION.test(part) ? [part.slice(1)] : [], ...isOne ? wordsOfAll('exchanged').map((ending) => stemOf(own + ending)) : []].filter((one) => one !== own));
  return [whole(own), ...(own.length > 2 && !isOne ? [own, ...beginnings] : beginnings).map(beginning), ...[...others].map(whole)];
}

/** A word as it is typed. Letters that are written without spaces stand one behind the other. */
type Typed = { typed: string; parts: string[] };
/** The words of a text, each once, and at most one more than `most`. */
function typedIn(text: string, most: number): Typed[] {
  const all = new Map<string, Typed>();
  let row: (Typed & { to: number }) | undefined;
  const close = () => {
    if (row) all.set(row.typed, row);
    row = undefined;
  };
  for (const { raw, from, to } of placed(text.normalize('NFC'))) for (const part of all.size + (row?.parts.length ?? 0) > most ? [] : askedParts(raw)) {
    if (!inRows(part) || row && row.to !== from) close();
    if (inRows(part)) {
      row ??= { typed: '', parts: [], to };
      row.parts.push(part);
      row.typed += raw;
      row.to = to;
    } else if (!all.has(part)) all.set(part, { typed: askedParts(raw).length === 1 ? raw : part, parts: [part] });
  }
  close();
  return [...all.values()];
}
const LITTLE: ReadonlySet<string> = new Set(wordsOfAll('little'));
const isLittle = ({ parts }: Typed) => parts.every((part) => LITTLE.has(part));
/** The little words count only when a wording has no others. */
const queryOf = (typed: Typed[]): Query => (typed.every(isLittle) ? typed : typed.filter((one) => !isLittle(one))).map(({ typed: written, parts }) => inRows(parts[0]!) ? [{ words: parts }] : waysOf(parts[0]!, written));
/** The words of a text, each with all its ways. */
export const queryFrom = (text: string): Query => queryOf(typedIn(text, MOST_WORDS));

const DAY = 24 * 60 * 60_000;
const dayAfter = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
/** A day of whoever asks, or a moment with its zone. */
function momentsOf(said: string, zone: string) {
  const [, day, time] = /^(\d{4}-\d\d-\d\d)(T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.exec(said) ?? [];
  // 30 February would be read as 2 March.
  if (!day || !new Date(`${day}T00:00:00Z`).toJSON()?.startsWith(day)) return undefined;
  if (!time) return { from: beginningOf(day, zone), to: beginningOf(dayAfter(day, 1), zone) };
  const from = Date.parse(said);
  return Number.isNaN(from) ? undefined : { from, to: from + 1 };
}

/** The words of a text that are not little ones, each as it was typed, with its ways. */
export const namedIn = (text: string) => typedIn(text, MOST_WORDS).filter((one) => !isLittle(one)).map((one) => ({ said: one.typed, query: queryOf([one]) }));

/** Whether a text with these words has all that is asked for. */
export function holdsAll(words: string[], query: Query) {
  const all = new Set(words);
  const stands = ({ words: row, start }: Term) => {
    const [first = ''] = row;
    if (row.length > 1) return words.some((one, at) => one === first && row.every((other, n) => words[at + n] === other));
    return all.has(first) || start && [...all].some((one) => one.startsWith(first));
  };
  return query.every((ways) => ways.some(stands));
}

const FILTERS: Record<string, (said: string, zone: string) => Sieve | undefined> = {
  source: (said) => ({ about: [aboutWord('source', said)] }),
  computer: (said) => ({ about: [aboutWord('computer', said)] }),
  project: (said) => ({ about: [aboutWord('project', said)] }),
  name: (said) => ({ about: [aboutWord('name', said)] }),
  collection: (said) => ({ about: [aboutWord('collection', said)] }),
  who: (said) => isWhom(said) ? { about: [aboutWord('who', said)] } : undefined,
  day: (said, zone) => { const its = said.includes('T') ? undefined : momentsOf(said, zone); return its && { about: [], ...its }; },
  from: (said, zone) => { const its = momentsOf(said, zone); return its && { about: [], from: its.from }; },
  to: (said, zone) => { const its = momentsOf(said, zone); return its && { about: [], to: its.to }; },
  'as-of': (said, zone) => { const its = momentsOf(said, zone); return its && { about: [], to: its.to }; },
};

/** The filters that take a day. */
const DAYS: ReadonlySet<string> = new Set(['day', 'from', 'to', 'as-of']);

export function sieveOf(sieves: Iterable<Sieve>): Sieve {
  const all = [...sieves];
  const [from, to] = [all.flatMap(({ from = [] }) => from), all.flatMap(({ to = [] }) => to)];
  return { about: all.flatMap(({ about }) => about), ...from.length ? { from: Math.max(...from) } : {}, ...to.length ? { to: Math.min(...to) } : {} };
}

/** The wording that is searched by meaning: the question itself, or else its words. Nothing where nobody searches that way. */
export function meantBy(question: unknown): string | undefined {
  const { words, question: said, before, by, read, next } = fieldsOf(question);
  if (by === 'words' || read !== undefined || next !== undefined) return undefined;
  const put = typeof before === 'string' ? before : said;
  const wording = typeof put === 'string' && put.trim() ? put : (Array.isArray(words) ? words : [words]).filter((one) => typeof one === 'string').join(' ');
  return askedWith(wording) || undefined;
}

export function askedFrom(question: unknown, { zone, day }: When): Asked | Refused {
  const { words: given, limit = LIMIT, question: _, by, ...others } = fieldsOf(question);
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MOST_RESULTS) return { refused: 'no such limit' };
  if (by !== undefined && by !== 'words') return { refused: 'no such value', about: 'by' };
  const filters = new Map<string, Sieve>();
  const texts: Record<string, string> = {};
  const days: Record<string, string> = { today: day, yesterday: dayAfter(day, -1) };
  for (const [name, value] of Object.entries(others)) {
    if (!Object.hasOwn(FILTERS, name)) return { refused: 'no such filter', about: name };
    const said = typeof value === 'string' ? DAYS.has(name) && Object.hasOwn(days, value) ? days[value]! : value : '';
    const sieve = said.trim() ? FILTERS[name]!(said, zone) : undefined;
    if (!sieve) return { refused: 'no such value', about: name };
    filters.set(name, sieve);
    texts[name] = said;
  }
  const wordings: { said: string; typed: Typed[] }[] = [];
  let left = MOST_WORDS;
  for (const said of Array.isArray(given) ? given : [given]) {
    if (typeof said !== 'string') continue;
    const typed = typedIn(said, left);
    left -= typed.flatMap(({ parts }) => parts).length;
    // Before the ways of a word are looked for, which is what takes long.
    if (left < 0) return { refused: 'too many words' };
    if (typed.length) wordings.push({ said, typed });
  }
  if (!wordings.length) return { refused: 'no words' };
  const little = wordings.flatMap(({ typed }) => typed.every(isLittle) ? [] : typed.filter(isLittle).map((one) => one.typed));
  const words = wordings.map(({ said, typed }) => ({ said, query: queryOf(typed) }));
  return { words, little: [...new Set(little)], filters, said: texts, limit };
}
