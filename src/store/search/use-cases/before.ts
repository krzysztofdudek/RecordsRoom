import type { Who } from '../../../both/conversations/offers.ts';
import { fieldsOf } from '../../../both/json.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { askedFrom, holdsAll, namedIn, type Asked, type Query, type When } from '../domain/question.ts';
import { isQuestion, pairsOf, sentencesOf } from '../domain/sentences.ts';
import { wordsOf } from '../domain/words.ts';
import type { Exchange, Index, Look, Shown } from '../ports/index.ts';
import type { Vectors } from '../ports/vectors.ts';
import { near } from './near.ts';
import { once, resultsOf } from './find.ts';

/** What the person typed, said or answered, and nothing that they pasted or that somebody only guessed to be theirs. */
const OWN: ReadonlySet<Who> = new Set(['the person, typed', 'the person, typed or pasted', 'the person, answering', 'the person, spoken']);
/** What a reply answers. */
const OTHERS: ReadonlySet<Who> = new Set(['an agent', 'another person']);
const FIRST = 5;
const CLOSEST = 8;
const MOST = 50;
/** A reply of so many sentences points at the message before it. */
const SHORT = 2;
/** Nobody reads beyond so many, and nobody waits longer. */
const ENOUGH = 200;
const PATIENCE = 800;

type Candidate = { id: number; number: number; at: number; before: number[]; leads?: true; desk?: true };

/** Where the person's own words hold all of it, and short replies to a message that does. The newest first, until there are enough or `isLate`: `stopped` says which. `answered`: the newest such answer of Front Desk, however many stand before it. */
function repliesOf(queries: Query[], look: Look, isLate: () => boolean) {
  const { holding, newest, desk } = look.around(queries, OTHERS);
  const all = queries.flat();
  const holds = (texts: string[]) => holdsAll(texts.flatMap(wordsOf), all);
  const [strict, leading]: [Candidate[], Candidate[]] = [[], []];
  const weigh = ({ its, before }: Exchange) => {
    const number = its[0]!.number;
    // A piece that holds the question beside the answer is replied to there.
    const own = its.filter(({ who }) => OTHERS.has(who));
    const replied = own.length ? own : before;
    if (!holding.every((some) => some.has(number) || replied.length > 0 && some.has(replied[0]!.number))) return;
    for (const { id, at, who } of its) {
      if (!OWN.has(who)) continue;
      const theirs = replied.map((one) => look.words(one.id));
      const said = theirs.flatMap(sentencesOf);
      const context = [...said.filter(isQuestion), ...said.slice(-1)];
      const mine = sentencesOf(look.words(id));
      const one = { id, number, at, before: replied.map((turn) => turn.id) };
      if (pairsOf(mine).some((pair) => holds([...context, ...pair]))) strict.push(one);
      else if (mine.length <= SHORT && theirs.length && holds(theirs)) leading.push({ ...one, leads: true });
    }
  };
  let answered: Candidate | undefined;
  for (const exchange of desk) {
    if (isLate()) break;
    const before = strict.length;
    weigh(exchange);
    if (strict.length === before) continue;
    answered = { ...strict[before]!, desk: true };
    break;
  }
  strict.length = leading.length = 0;
  for (const exchange of newest) {
    const stopped = strict.length >= ENOUGH ? 'enough' as const : isLate() ? 'late' as const : undefined;
    if (stopped) return { strict, leading, answered, stopped };
    weigh(exchange);
  }
  return { strict, leading, answered };
}

/** Without what stands twice: copied into a further conversation, or told by T3 and by the agent's program. The newest first. */
function single(all: Candidate[], look: Look) {
  const seen = new Set<string>();
  const byId = new Map(all.map((one) => [one.id, one]));
  return once(all.toSorted((a, b) => b.at - a.at || b.id - a.id).map(({ id }) => id), look).map((id) => byId.get(id)!).filter(({ id, at }) => {
    const key = `${at} ${look.words(id)}`;
    return !seen.has(key) && !!seen.add(key);
  });
}

/** `beforeIt`: what it replies to. Of a reply that points at it, all of it that fits, and else its last question. */
export type Reply = Shown & { without: string[]; beforeIt?: { who: Who; program?: string; name?: Shown['name']; text: Shown['text'] } };

function shownWith({ id, before, leads }: Candidate, query: Query, look: Look): Reply {
  const shown: Reply = { ...look.show(id, query), without: [] };
  const last = before.at(-1);
  if (last === undefined) return shown;
  const { who, name, program, text } = look.show(last, query);
  const sentences = sentencesOf(look.words(last));
  return { ...shown, beforeIt: { who, ...name ? { name } : {}, ...program === undefined ? {} : { program }, text: leads ? text : { outside: sentences.findLast(isQuestion) ?? sentences.at(-1) ?? '' } } };
}

function answerOf(asked: Asked, look: Look, isLate: () => boolean, close: Awaited<ReturnType<typeof near>>) {
  const queries = asked.words.flatMap(({ query }) => query).map((ways): Query => [ways]);
  const all = queries.flat();
  // One word alone says too little about what somebody said.
  const { strict, leading, answered, stopped } = queries.length > 1 ? repliesOf(queries, look, isLate) : { strict: [], leading: [], answered: undefined, stopped: undefined };
  const fromDesk = answered ? [answered] : [];
  const holding = single([...strict, ...fromDesk], look);
  const newest = holding.slice(0, FIRST);
  const theDesk = holding.find(({ desk }) => desk);
  // The newest answer of Front Desk has a place, however many are newer.
  if (theDesk && !newest.includes(theDesk)) newest[FIRST - 1] = theDesk;
  const first = newest.map((one) => shownWith(one, all, look));
  const taken = new Set([...strict, ...fromDesk].map(({ number }) => number));
  const leads = single(leading.filter(({ number }) => !taken.has(number)), look).slice(0, CLOSEST).map((one) => shownWith(one, all, look));
  for (const { number } of leads) taken.add(number);
  const found = resultsOf({ ...asked, limit: Math.min(MOST, CLOSEST + taken.size) }, look, close === 'failed' ? [] : close);
  const rest = found.results.filter(({ number }) => !taken.has(number)).toSorted((a, b) => Number(OWN.has(b.who)) - Number(OWN.has(a.who)));
  return { first, count: holding.length, ...stopped ? { stopped } : {}, closest: [...leads, ...rest].slice(0, CLOSEST), state: found.state };
}

/**
 * What the person said about a question that somebody wants to put to them. `first`: the newest of the `count` places
 * where their own words hold all the words, and `stopped` when older ones were not looked at. `closest`: what else is near. `also`: what the question says beside the words.
 */
export async function before(index: Index, vectors: Vectors, question: unknown, when: When, clock: Clock, numbers?: Float32Array) {
  // `by` is for the search by meaning, which `askedFrom` judges.
  const { before: put, words: given, by, ...more } = fieldsOf(question);
  const wording = typeof put === 'string' ? put : '';
  const named = namedIn(wording);
  const asked = askedFrom({ ...more, ...by === undefined ? {} : { by }, words: Array.isArray(given) && given.length ? given : named.map(({ said }) => said) }, when);
  if ('refused' in asked) return asked;
  // It takes no filter and no limit.
  const [other] = Object.keys(more);
  if (other !== undefined) return { refused: 'no such filter' as const, about: other };
  const looked = asked.words.flatMap(({ query }) => query);
  const told = {
    words: asked.words.map(({ said }) => said), notLookedFor: asked.little,
    also: named.filter(({ query }) => !looked.some((ways) => holdsAll(query.flatMap(([asWritten]) => asWritten!.words.flatMap(wordsOf)), [ways]))).map(({ said }) => said),
    isOneWord: looked.length < 2,
  };
  let close: Awaited<ReturnType<typeof near>> = [];
  try {
    if (numbers) close = await near(index, vectors, asked, numbers);
  } catch {
    // Whatever it is, the search by words goes on, and the answer says that the other one failed.
    close = 'failed';
  }
  const isBroken = close === 'failed';
  // The time counts for the reading of what was said, and begins with it.
  const found = await index.look((look) => {
    const began = Date.parse(clock.now());
    return answerOf(asked, look, () => Date.parse(clock.now()) - began >= PATIENCE, close);
  });
  return found === 'no-index' ? { ...told, first: [], count: 0, closest: [], state: undefined, isBroken } : found === 'failed' ? found : { ...told, ...found, isBroken };
}
