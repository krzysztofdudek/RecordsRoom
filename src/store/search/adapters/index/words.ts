import { isDamage } from '../../../../both/database.ts';
import { BY_ID, type Holds, type Said, type Who } from '../../../../both/conversations/offers.ts';
import { fromJson } from '../../../../both/json.ts';
import { aboutWord, BY_ITS_ID, backFrom, IS_NOBODYS, NUMBERS, TITLES, UNITS, namesOf, placesWithin, shownOf, unitAt, type Twin } from '../../domain/entry.ts';
import { excerptOf } from '../../domain/excerpt.ts';
import { mondayOf, REST, WEEK } from '../../domain/meaning.ts';
import { type Query, type Sieve } from '../../domain/question.ts';
import type { Around, Exchange, Index, Look, Shown, Stands, Turn } from '../../ports/index.ts';
import { FORM, type File, type IndexFiles } from './files.ts';

/** So many texts with what was asked for are weighed. */
const WEIGHED = 25_000;
type Thing = { number: number; version: string; source: string; place: string; id: string; conversation: number; computer: string; at: number; title: string | null; given: number | null; project: string | null; back: number | null; same: Uint8Array | null; copied: number | null; holds: string | null };
/** What people call the program that wrote the conversations of a source. In T3 each conversation says it. */
const AGENTS: ReadonlyMap<string, string> = new Map([['claude-code', 'Claude Code'], ['codex', 'Codex'], ['copilot', 'Copilot']]);
/** The sources of conversations with an agent. */
const TALKS: ReadonlySet<string> = new Set(['t3', ...AGENTS.keys()]);
type Unit = { who: Who; name: string | null; text: string };

/** Each word goes in quotes, so none is taken for a sign of the search. No word has a quote in it. */
const matching = (query: Query, about: string[]) => [
  ...query.map((ways) => `(${ways.map(({ words, start }) => `"${words.join(' ')}"${start ? '*' : ''}`).join(' OR ')})`),
  ...about.map((word) => `"${word}"`),
].join(' AND ');

function lookInto(file: File, weighed: number): Look {
  const thing = file.prepare('select number, source, place, things.id as id, conversation, computer, at, title, given, project, back, same, copied, holds, version from things join conversations on conversations.id = conversation where number = ?');
  const columns = `number, version, hex(sum) as sum, names, ${IS_NOBODYS} as nobodys`;
  const inConversation = file.prepare(`select ${columns} from things where conversation = ? and id = ? and given is null`);
  const byId = file.prepare(`select ${columns} from things join conversations on conversations.id = conversation where ${BY_ITS_ID}`);
  const textsOf = ({ source, conversation }: Pick<Thing, 'source' | 'conversation'>, id: string) => BY_ID.has(source) ? byId.all(source, id, conversation) : inConversation.all(conversation, id);
  const twinsOf = (one: Thing) => (textsOf(one, one.id) as (Twin & { names: string | null })[])
    .map((twin) => ({ ...twin, names: fromJson(twin.names ?? '[]') as string[] }));
  const calledNow = file.prepare(`select title from things where conversation = ? and given is not null order by ${TITLES} limit 1`);
  const unitsOf = file.prepare(`select who, name, text from units where unit between ? * ${UNITS} and ? * ${UNITS} + ${UNITS - 1} order by unit`);
  const original = file.prepare('select number from things where same = ? and copied is null order by number limit 1');
  /** The number of the last text that is weighed, when more have it. */
  const beyond = (what: string, first: number, last: number) => (file.prepare('select rowid as place from words where words match ? and rowid between ? and ? order by rowid desc limit 1 offset ?').get(what, first, last, weighed - 1) as { place: number } | undefined)?.place;
  // The program has a row of its own in T3's conversations, and its id begins with this.
  const ofProgram = file.prepare("select holds from things where conversation = ? and id >= 'provider_threads/' and id < 'provider_threads0' and holds is not null order by number desc limit 1");
  const programOf = (source: string, conversation: number) => {
    const { program }: Partial<Holds> = source === 't3' ? fromJson((ofProgram.get(conversation) as { holds: string } | undefined)?.holds ?? '{}') as Partial<Holds> : { program: AGENTS.get(source) };
    return program === undefined ? {} : { program };
  };
  const calledIn = (conversation: number) => ({ outside: (calledNow.get(conversation) as { title: string } | undefined)?.title ?? '' });
  const titleOf = (one: Thing) => one.given === null && one.title !== null ? { outside: one.title } : calledIn(one.conversation);
  const about = (one: Thing) => ({
    number: one.number, ...programOf(one.source, one.conversation), source: one.source, place: { outside: one.place }, id: { outside: one.id }, computer: one.computer, at: new Date(one.at).toISOString(),
    ...one.project === null ? {} : { project: { outside: one.project } },
    ...one.back ? { back: backFrom(one.back) } : {},
    ...one.version.startsWith('gone/') ? { gone: one.version.slice(5) } : {},
    ...one.source === 'collection' ? { collection: one.place.slice('collection/'.length) } : {},
    names: (one.given === null ? namesOf(one.source, twinsOf(one), one.number) : []).map((outside) => ({ outside })),
    title: titleOf(one),
  });
  const natives = file.prepare("select distinct json_extract(holds, '$.native') as native from things where conversation = ? and id >= 'provider_threads/' and id < 'provider_threads0' and json_extract(holds, '$.native') is not null");
  /** A program that sent out another agent has that one's conversation beside its own. */
  const nativeOf = ({ source, place, conversation, holds }: Thing) => {
    if (source !== 't3') return [place];
    const { native } = fromJson(holds ?? '{}') as { native?: string };
    return [...native === undefined ? [] : [native], ...natives.all(conversation).map((row) => row.native as string)];
  };
  const read = (id: number) => thing.get(Math.floor(unitAt(id) / UNITS)) as Thing;
  const listed = file.prepare('select 1 from words where rowid = ?');
  const signOf = file.prepare('select sign from units where unit = ?');
  const having = file.prepare('select rowid as place from words where words match ?');
  /** `at`: the column that holds the place. The place says the day. Only on a day of which less than all is asked for, the entry has to say the moment, and looking at it takes long. */
  const within = ({ from = 0, to = Number.MAX_SAFE_INTEGER }: Sieve, { more, whole }: ReturnType<typeof placesWithin>, at = 'words.rowid') => more ? `and (${at} between ${whole.first} and ${whole.last} or (select at from things where number = ${at} % ${NUMBERS} / ${UNITS}) between ${from} and ${to - 1})` : '';
  const unit = (id: number) => file.prepare('select who, name, text from units where unit = ?').get(unitAt(id)) as Unit;

  return {
    match: (query: Query, sieve: Sieve, most: number) => {
      const what = matching(query, sieve.about);
      const places = placesWithin(sieve.from, sieve.to);
      const { first, last } = places;
      const from = beyond(what, first, last);
      const ids = file.prepare(`select rowid as place from words where words match ? and rowid between ? and ? ${within(sieve, places)} order by bm25(words, 1.0, 0.0), rowid desc limit ?`).all(what, from ?? first, last, most).map((row) => row.place as number);
      return { ids, cut: from !== undefined };
    },
    isCommon: (query) => beyond(matching(query, []), 0, Number.MAX_SAFE_INTEGER) !== undefined,
    around: (queries, replies): Around => {
      const placesOf = (what: string) => file.prepare('select rowid as place from words where words match ? order by rowid desc').all(what).map((row) => row.place as number);
      const numberAt = (place: number) => Math.floor(unitAt(place) / UNITS);
      const holding = queries.map((query) => new Set(placesOf(matching(query, [])).map(numberAt)));
      const standing = file.prepare('select number, conversation from json_each(?) cross join things on number = value order by at desc, number desc');
      const piecesOf = (numbers: Iterable<number>) => standing.all(JSON.stringify([...numbers])) as { number: number; conversation: number }[];
      const [rarest = new Set<number>()] = holding.toSorted((a, b) => a.size - b.size);
      /** The conversations that have the rarest of what was asked for, and whether one piece there has all of it. What very many have stands in nearly every conversation, so to look for it there takes longer than it saves. */
      const reached = rarest.size > weighed ? undefined : new Map<number, boolean>();
      if (reached) for (const { number, conversation } of piecesOf(rarest)) reached.set(conversation, reached.get(conversation) || holding.every((some) => some.has(number)));
      /** Without a word of its own a piece can only reply to a message that has them all. */
      const mayHold = (number: number, conversation: number) => !reached || reached.get(conversation) || reached.has(conversation) && holding.some((some) => some.has(number));
      const turns = file.prepare(`select unit as id, number, who, at from things join units on unit between number * ${UNITS} and number * ${UNITS} + ${UNITS - 1} where conversation = ? and listed is not null and text <> '' order by at, number, unit`);
      const read = new Map<number, Map<number, Exchange>>();
      /** A conversation is read once it is reached. */
      const exchangesOf = (conversation: number) => {
        const known = read.get(conversation);
        if (known) return known;
        const exchanges = new Map<number, Exchange>();
        let before: Turn[] = [];
        for (const [one, its] of Map.groupBy(turns.all(conversation) as Turn[], (turn) => turn.number)) {
          exchanges.set(one, { its, before });
          const replied = its.filter(({ who }) => replies.has(who));
          if (replied.length) before = replied;
        }
        read.set(conversation, exchanges);
        return exchanges;
      };
      // An answer of Front Desk, one that was handed to another tool, and a box of T3 that asked hold their question themselves. A quotation in a message does not.
      const asks = "source in ('front-desk', 'assistant') or source = 't3' and things.id >= 'turn_items/' and things.id < 'turn_items0'";
      const asking = file.prepare(`select ${asks} as asks from things join conversations on conversations.id = conversation where number = ?`);
      /** It begins from what the person wrote, for that is little beside all that has the words. A place says the day, and the moment is looked up day by day. */
      function* newest(about: string[]) {
        const places = placesOf(matching([], [aboutWord('who', 'person'), ...about]));
        for (let from = 0, to = 0; from < places.length; from = to) {
          const day = Math.floor(places[from]! / NUMBERS);
          while (to < places.length && Math.floor(places[to]! / NUMBERS) === day) to++;
          for (const { number, conversation } of piecesOf(new Set(places.slice(from, to).map(numberAt)))) {
            const exchange = mayHold(number, conversation) ? exchangesOf(conversation).get(number) : undefined;
            if (exchange) yield asking.get(number)!.asks ? { ...exchange, asks: true as const } : exchange;
          }
        }
      }
      return { holding, newest: newest([]), desk: newest([aboutWord('source', 'front-desk')]) };
    },
    words: (id) => unit(id).text,
    // Each is found by its sign, all of them at once: SQLite would gather every text for a beginning again for each one that is asked.
    holds: (ids, queries) => {
      const signs = ids.flatMap((id) => (signOf.get(unitAt(id)) as { sign: string | null }).sign ?? []);
      if (!signs.length) return queries.map(() => new Set());
      const these = `(${signs.map((sign) => `"${sign}"`).join(' OR ')})`;
      return queries.map((query) => new Set(having.all(`${these} AND ${matching(query, [])}`).map(({ place }) => place as number)));
    },
    conversationOf: (id) => read(id).conversation,
    saying: (id) => {
      const one = read(id);
      if (!TALKS.has(one.source)) return undefined;
      const { who, text } = unit(id);
      return { isT3: one.source === 't3', native: nativeOf(one), at: one.at, who, words: text.replace(/\s+/g, ' ').trim() };
    },
    show: (id, query, from = 0): Shown => {
      const one = read(id);
      const { who, name, text: whole } = unit(id);
      const { text, ...cut } = excerptOf(whole.slice(from), query);
      return { ...about(one), who, ...name === null ? {} : { name: { outside: name } }, text: { outside: text }, ...from ? { before: true as const } : {}, ...cut };
    },
    weeks: () => {
      // An index that the writer of this release has not opened yet keeps no sums, so its words are walked.
      const kept = file.prepare("select 1 from sqlite_master where name = 'weeks'").get() ? 'select week, places, sum from weeks' : `select ${WEEK} as week, count(*) as places, sum(rowid % ${REST}) as sum from words_docsize group by week`;
      return Object.fromEntries((file.prepare(kept).all() as { week: number; places: number; sum: number }[]).map(({ week, places, sum }) => [mondayOf(week), { places, sum }]));
    },
    places: (sieve) => {
      const places = placesWithin(sieve.from, sieve.to);
      const { first, last } = places;
      // SQLite reads all of `words` for a stretch of places without a word to match. `words_docsize`, where FTS5 keeps a row for each of them, has them by their number.
      const [table, at, what] = sieve.about.length ? ['words', 'words.rowid', 'words match ? and'] : ['words_docsize', 'words_docsize.id', ''];
      const all = file.prepare(`select ${at} as place from ${table} where ${what} ${at} between ? and ? ${within(sieve, places, at)} order by ${at}`);
      return all.all(...sieve.about.length ? [matching([], sieve.about)] : [], first, last).map(({ place }) => place as number);
    },
    isListed: (id) => listed.get(id) !== undefined,
    worded: (id) => {
      const { source, title } = read(id);
      const { who, text } = unit(id);
      return { source, title: title ?? '', who, text };
    },
    timesOf: (id) => {
      const { at, came } = file.prepare('select at, came from things where number = ?').get(Math.floor(unitAt(id) / UNITS)) as { at: number; came: string };
      return { at: new Date(at).toISOString(), came };
    },
    conversation: (number) => {
      const one = thing.get(number) as Thing | undefined;
      if (!one) return undefined;
      const entries = () => {
        const all = file.prepare(`select number, id, version, hex(sum) as sum, at, back, holds, ${IS_NOBODYS} as nobodys, exists (select 1 from units where unit between number * ${UNITS} and number * ${UNITS} + ${UNITS - 1} and text <> '') as says from things where conversation = ? and given is null`).all(one.conversation) as (Twin & { id: string; at: number; back: number | null; holds: string | null; says: number })[];
        const shown = new Set([...Map.groupBy(all, ({ id }) => id)].flatMap(([id, twins]) => shownOf(one.source, BY_ID.has(one.source) ? textsOf(one, id) as Twin[] : twins)));
        return all.filter((entry) => shown.has(entry.number)).toSorted((a, b) => a.at - b.at || a.number - b.number)
          .map(({ number, id, at, back, holds, says }): Stands => ({ number, id, at: new Date(at).toISOString(), says: says === 1, ...back ? { back: backFrom(back) } : {}, ...holds === null ? {} : { holds: fromJson(holds) as Holds } }));
      };
      return { id: one.id, source: one.source, computer: one.computer, title: titleOf(one), ...programOf(one.source, one.conversation), entries };
    },
    said: (number) => {
      const { copied, same } = thing.get(number) as Thing;
      const first = copied ? (original.get(same) as { number: number } | undefined)?.number ?? number : number;
      return (unitsOf.all(first, first) as Unit[]).map(({ who, name, text }): Said => ({ who, ...name === null ? {} : { name }, text }));
    },
    state: () => {
      const { whole } = file.prepare('select whole from state').get() as { whole: number | null };
      const files = file.prepare('select name, upto, passed from files order by name desc').all() as { name: string; upto: number; passed: string | null }[];
      // The weeks are kept as the index is written. Counting `things` would read all that was made of it so far.
      const { things } = file.prepare('select iif((select whole from state) is null, (select coalesce(sum(places), 0) from weeks), 0) as things').get() as { things: number };
      // The writer of this release has not opened an index without this table yet.
      const kept = file.prepare("select 1 from sqlite_master where name = 'left_out'").get() ? 'select lacks, things from left_out' : "select '' as lacks, count(*) as things from things where missing is not null";
      const lacks = Object.fromEntries((file.prepare(kept).all() as { lacks: string; things: number }[]).map((one) => [one.lacks, one.things]));
      return {
        isWhole: whole !== null,
        files: Object.fromEntries(files.flatMap(({ name, upto, passed }) => passed === null ? [[name, upto]] : [])),
        passed: files.flatMap(({ name, passed }) => passed === null ? [] : [name]),
        things, leftOut: Object.values(lacks).reduce((so, n) => so + n, 0), lacks,
      };
    },
  };
}

/** While the index is made in a new form, the one of the form before answers. `weighed`: of so many texts with what was asked for the best are found. */
export function wordsIn(files: IndexFiles, form: number = FORM, weighed: number = WEIGHED): Index {
  /** Nothing when there is none, or when it is neither whole nor asked for as it is. */
  const asked = <T>(one: number, half: boolean, work: (look: Look) => T): T | undefined => {
    const file = files.open(one);
    try {
      file.exec('begin');
      // The writer has made the file and not yet its tables.
      if (!file.prepare('select 1 from sqlite_master').get()) return undefined;
      const { whole, any } = file.prepare('select whole, exists (select 1 from things) as "any" from state').get() as { whole: number | null; any: number };
      return whole !== null || half && any ? work(lookInto(file, weighed)) : undefined;
    } finally {
      if (file.isTransaction) file.exec('commit');
      files.close(file);
    }
  };
  const looked = <T>(work: (look: Look) => T, isFirst: boolean): T | 'failed' | undefined => {
    const forms = files.forms().filter((one) => one <= form).toReversed();
    for (const { one, half } of [...forms.map((one) => ({ one, half: false })), ...forms.filter((one) => one === form).map((one) => ({ one, half: true }))]) {
      try {
        const found = asked(one, half, work);
        if (found) return found;
      } catch (error) {
        if ((error as { errcode?: number }).errcode === undefined || !isFirst && !isDamage(error)) throw error;
        if (isFirst) return undefined;
        files.report(one);
        return 'failed';
      }
    }
    return undefined;
  };
  return {
    // Twice, for the writer may be putting a new file in the place of this one, which takes an instant.
    look: async (work) => looked(work, true) ?? looked(work, false) ?? 'no-index',
  };
}
