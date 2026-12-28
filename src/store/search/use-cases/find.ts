import { goesBefore, isSameSaying, type Saying } from '../domain/entry.ts';
import { askedFrom, sieveOf, type Asked, type Query, type Sieve, type When } from '../domain/question.ts';
import type { Index, Look } from '../ports/index.ts';

/** So many are looked at, and so many for each part when nothing holds all. */
const POOL = 200;
const SOME = 50;
/** So many of one conversation come before all the others had their place. */
const OF_ONE = 3;
/** Of more entries, each one is not looked for alone. */
const FEW = 8;

const asItWasAsked = (query: Query): Query => query.map((ways) => ways.slice(0, 1));
/** One long conversation does not hide the rest: what it has more than its share stands behind the others. */
function spread(ids: number[], look: Look) {
  const had = new Map<number, number>();
  const first = ids.filter((id) => {
    const conversation = look.conversationOf(id);
    const n = (had.get(conversation) ?? 0) + 1;
    had.set(conversation, n);
    return n <= OF_ONE;
  });
  return [...first, ...ids.filter((id) => !first.includes(id))];
}

/** Without what T3 and the agent's program both have: one of the two stands in the place of the better one. */
function once(ids: number[], look: Look) {
  const byWords = new Map<string, { at: number; said: Saying }[]>();
  const kept: number[] = [];
  for (const id of ids) {
    const said = look.saying(id);
    const alike = said && byWords.get(said.words) || [];
    const twin = said && alike.find((other) => isSameSaying(said, other.said));
    if (!twin) {
      if (said) byWords.set(said.words, [...alike, { at: kept.length, said }]);
      kept.push(id);
    } else if (goesBefore(said, twin.said)) {
      kept[twin.at] = id;
      twin.said = said;
    }
  }
  return kept;
}

/** Those with some of what was asked for, the most of it first. Each part is looked for alone too, or the texts with a common word would crowd out the older ones with a rare one. */
function withSome({ words, limit }: Asked, sieve: Sieve, look: Look) {
  const any = [words.flatMap(({ query }) => query.flat())];
  const pools = [any, ...words.length <= FEW ? words.map(({ query }) => query) : []].map((query) => look.match(query, sieve, Math.max(SOME, limit * 2)));
  const found = [...new Set(pools.flatMap(({ ids }) => ids))].map((id) => {
    const held = look.holds(id, words.map(({ query }) => query));
    return { id, without: words.filter((_, at) => !held[at]).map(({ said }) => said) };
  }).filter(({ without }) => without.length < words.length);
  const groups = [...Map.groupBy(found, ({ without }) => without.length)].toSorted(([a], [b]) => a - b).map(([, all]) => all);
  const ids = once(groups.flatMap((all) => spread(all.map(({ id }) => id), look)), look);
  return { found: ids.slice(0, limit + 1).map((id) => found.find((one) => one.id === id)!), cut: pools.some(({ cut }) => cut) };
}

/** What was asked for, as whoever answers tells it again. */
const toldOf = ({ words, said, limit, little }: Asked) => ({ words: words.map((one) => one.said), filters: said, limit, notLookedFor: little });

function resultsOf(asked: Asked, look: Look) {
  const { words, filters, limit } = asked;
  const all = words.flatMap(({ query }) => query);
  const sieve = sieveOf(filters.values());
  const most = Math.max(POOL, limit * 4);
  // A text with the words as they were asked for stands before one with their other forms.
  const first = look.match(asItWasAsked(all), sieve, most);
  const exact = once(spread(first.ids, look), look);
  const forms = exact.length > limit ? { ids: [], cut: false } : look.match(all, sieve, most);
  const whole = once([...exact, ...spread(forms.ids.filter((id) => !first.ids.includes(id)), look)], look).slice(0, limit + 1).map((id) => ({ id, without: [] as string[] }));
  const some = whole.length || words.length === 1 ? { found: [], cut: false } : withSome(asked, sieve, look);
  const finds = (sieves: Sieve[]) => look.match(all, sieveOf(sieves), 1).ids.length > 0;
  const guilty = whole.length ? [] : [...filters.keys()].filter((name) => finds([...filters].flatMap(([other, its]) => other === name ? [] : [its])));
  const found = whole.length ? whole : some.found;
  return {
    ...toldOf(asked),
    results: found.slice(0, limit).map(({ id, without }) => ({ ...look.show(id, all), without })),
    more: found.length > limit,
    // None alone, and still something without them: it takes them all.
    leftNothing: guilty.length || whole.length || !filters.size || !finds([]) ? guilty : [...filters.keys()],
    common: first.cut || forms.cut || some.cut ? words.filter(({ query }) => query.some((ways) => look.isCommon([ways]))).map(({ said }) => said) : [],
    state: look.state(),
  };
}

/**
 * What holds all the words that are asked for. When nothing does, what holds some of them, and each result says `without`
 * which. `leftNothing`: the filters without which something would hold them all. `common`: words that stand in so many
 * texts that only the latest of these were weighed. `notLookedFor`: little words of a longer wording. Without a `state` there is no index. Or what is wrong with the question.
 */
export async function find(index: Index, question: unknown, when: When) {
  const asked = askedFrom(question, when);
  if ('refused' in asked) return asked;
  const found = await index.look((look) => resultsOf(asked, look));
  return found === 'no-index' ? { ...toldOf(asked), results: [], more: false, leftNothing: [], common: [] } : found;
}
