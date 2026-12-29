import { placed, wordsOf } from './words.ts';

/** One way in which an asked word may stand: a word, or a row of letters written without spaces. `start`: also as the beginning of a longer one. */
export type Term = { words: string[]; start?: true };
type Span = { from: number; to: number };
type Found = Span & { word: number };

/** So much of a text stands beside a result. */
const SOME = 600;
/** So far behind the first of the asked words the rest of a long text is looked at, for looking at a whole file takes seconds. */
const FAR = 200_000;
/** So far from its end a cut looks for a space. */
const NEAR = 60;

/** A short text whole, and of a long one the place where most different words of the question meet, or its beginning. `before` and `after`: something was left out there. */
export function excerptOf(text: string, asked: Term[][]) {
  const { from, to } = text.length <= SOME ? { from: 0, to: text.length } : around(text, meeting(found(text, asked), asked.length));
  return { text: text.slice(from, to), ...from > 0 ? { before: true as const } : {}, ...to < text.length ? { after: true as const } : {} };
}

/** The shortest stretch with the most different words, the first of several. One with all the asked words ends the look. */
function meeting(places: Iterable<Found>, wanted: number): Span | undefined {
  const all: Found[] = [];
  const inside = new Map<number, number>();
  let first = 0;
  let most = 0;
  let best: Span | undefined;
  for (const last of places) {
    all.push(last);
    inside.set(last.word, (inside.get(last.word) ?? 0) + 1);
    // The first of them goes once it is too far away, or stands there again.
    for (let one = all[first]!; one !== last && (last.to - one.from > SOME || inside.get(one.word)! > 1); one = all[first]!) {
      const left = inside.get(one.word)! - 1;
      if (left) inside.set(one.word, left);
      else inside.delete(one.word);
      first += 1;
    }
    const span = { from: all[first]!.from, to: last.to };
    if (inside.size > most || inside.size === most && best && span.to - span.from < best.to - best.from) [best, most] = [span, inside.size];
    if (most === wanted) break;
  }
  return best;
}

/** Where any form of an asked word stands. `word`: which of them. */
function* found(text: string, asked: Term[][]): Generator<Found> {
  const terms = asked.flatMap((all, word) => all.map(({ words, start }) => ({ words, start, word })));
  const rows = terms.filter(({ words }) => words.length > 1);
  const single = terms.filter(({ words }) => words.length === 1);
  // Few words make up a long text, so each is looked at once.
  const known = new Map<string, { terms: string[]; word?: number }>();
  const which = (raw: string) => {
    const terms = wordsOf(raw);
    const its = single.find(({ words: [is] }) => terms.includes(is!)) ?? single.find(({ words: [is], start }) => start && terms.some((term) => term.startsWith(is!)));
    return { terms, word: its?.word };
  };
  const longest = Math.max(0, ...rows.map(({ words }) => words.length));
  /** The last few, for words that are a row of letters. */
  const before: { part: string; from: number }[] = [];
  let end = Infinity;
  for (const { raw, from, to } of placed(text)) {
    if (from > end) return;
    const out: Found[] = [];
    const { terms, word } = known.get(raw) ?? which(raw);
    known.set(raw, { terms, word });
    if (word !== undefined) out.push({ word, from, to });
    if (longest) for (const part of terms) {
      before.push({ part, from });
      if (before.length > longest) before.shift();
      for (const { words, word: row } of rows) {
        const its = before.slice(-words.length);
        if (its.length === words.length && its.every((one, at) => one.part === words[at])) out.push({ word: row, from: its[0]!.from, to });
      }
    }
    if (out.length) end = Math.min(end, out[0]!.from + FAR);
    yield* out;
  }
}

/** As much as fits, a third of the room before the words and the rest behind them, cut between words. */
function around(text: string, words?: Span): Span {
  const wanted = words ? Math.max(0, Math.min(words.from, words.from - Math.floor((SOME - (words.to - words.from)) / 3), text.length - SOME)) : 0;
  const from = wanted ? between(text, wanted, 1, words?.from ?? wanted) : 0;
  const to = Math.min(text.length, from + SOME);
  return { from, to: to === text.length ? to : between(text, to, -1, Math.max(from + 1, Math.min(words?.to ?? 0, to))) };
}

/** The nearest place in this direction where no word is cut, but never beyond a limit; without a space there, one where no letter is. */
function between(text: string, at: number, way: 1 | -1, limit: number) {
  for (let i = at; Math.abs(i - at) < NEAR && (limit - i) * way >= 0; i += way) if (/\s/.test(text[i - 1] ?? ' ')) return i;
  let i = at;
  while ((limit - i) * way > 0 && (/^[\p{M}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\udc00-\udfff]/u.test(text.slice(i, i + 2)) || /[\ud800-\udbff\u200d]/.test(text[i - 1] ?? ''))) i += way;
  return i;
}
