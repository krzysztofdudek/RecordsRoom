import { isDamage } from '../../../../both/database.ts';
import type { Holds } from '../../../../both/conversations/offers.ts';
import { fromJson } from '../../../../both/json.ts';
import { namesOf, numberAt, placesWithin, shownOf, type Twin } from '../../domain/entry.ts';
import { excerptOf } from '../../domain/excerpt.ts';
import { holdsAll, type Query, type Sieve } from '../../domain/question.ts';
import { wordsOf } from '../../domain/words.ts';
import type { Gaps, Index, Look, Shown } from '../../ports/index.ts';
import { FORM, type File, type IndexFiles } from './files.ts';

/** So many texts with what was asked for are weighed. */
const WEIGHED = 25_000;
const DAY = 24 * 60 * 60_000;
type Thing = { number: number; source: string; place: string; id: string; conversation: number; computer: string; at: number; title: string | null; given: number | null; text: string | null; holds: string | null; listed: number };

/** Each word goes in quotes, so none is taken for a sign of the search. No word has a quote in it. */
const matching = (query: Query, about: string[]) => [
  ...query.map((ways) => `(${ways.map(({ words, start }) => `"${words.join(' ')}"${start ? '*' : ''}`).join(' OR ')})`),
  ...about.map((word) => `"${word}"`),
].join(' AND ');

function lookInto(file: File, isOld: boolean): Look {
  const thing = file.prepare('select number, source, place, things.id as id, conversation, computer, at, title, given, text, holds, listed is not null as listed from things join conversations on conversations.id = conversation where number = ?');
  const twinsOf = (one: Thing) => (file.prepare('select number, version, hex(sum) as sum, names from things where conversation = ? and id = ? and given is null').all(one.conversation, one.id) as (Twin & { names: string | null })[])
    .map((twin) => ({ ...twin, names: fromJson(twin.names ?? '[]') as string[] }));
  const calledNow = file.prepare('select title from things where conversation = ? and given is not null order by given desc, number desc limit 1');
  /** The number of the last text that is weighed, when more have it. */
  const beyond = (what: string, first: number, last: number) => (file.prepare('select rowid as place from words where words match ? and rowid between ? and ? order by rowid desc limit 1 offset ?').get(what, first, last, WEIGHED - 1) as { place: number } | undefined)?.place;
  const about = (one: Thing) => ({
    source: one.source, place: { outside: one.place }, id: { outside: one.id }, computer: one.computer, at: new Date(one.at).toISOString(),
    names: (one.given === null ? namesOf(one.source, twinsOf(one), one.number) : []).map((outside) => ({ outside })),
    title: { outside: one.given === null && one.title !== null ? one.title : (calledNow.get(one.conversation) as { title: string } | undefined)?.title ?? '' },
  });
  const read = (id: number) => thing.get(numberAt(id)) as Thing;

  return {
    match: (query: Query, sieve: Sieve, most: number) => {
      const what = matching(query, sieve.about);
      const { first, last, more } = placesWithin(sieve.from, sieve.to);
      const from = beyond(what, first, last);
      // The place says the day. When less than a day is asked for, the entry has the moment.
      const within = more ? `and (select at from things where number = words.rowid % ${2 ** 37}) between ${sieve.from ?? 0} and ${(sieve.to ?? Number.MAX_SAFE_INTEGER) - 1}` : '';
      const ids = file.prepare(`select rowid as place from words where words match ? and rowid between ? and ? ${within} order by bm25(words, 1.0, 0.0), rowid desc limit ?`).all(what, from ?? first, last, most).map((row) => row.place as number);
      return { ids, cut: from !== undefined };
    },
    isCommon: (query) => beyond(matching(query, []), 0, Number.MAX_SAFE_INTEGER) !== undefined,
    // SQLite would gather every text for a beginning again for each one that is asked.
    holds: (id, queries) => {
      const { title, text } = read(id);
      const words = [title ?? '', text ?? ''].flatMap(wordsOf);
      return queries.map((query) => holdsAll(words, query));
    },
    conversationOf: (id) => read(id).conversation,
    show: (id, query): Shown => {
      const one = read(id);
      const { text, ...cut } = excerptOf(one.text ?? '', query);
      return { ...about(one), text: { outside: text }, ...cut };
    },
    entries: (source, place, id) => {
      const all = file.prepare('select number from things where conversation = (select id from conversations where source = ? and place = ?) and id = ?').all(source, place, id).map((row) => thing.get(row.number as number) as Thing);
      const shown = all[0] ? shownOf(source, twinsOf(all[0])) : [];
      return all.filter((one) => one.given !== null || shown.includes(one.number)).map((one) => ({ ...about(one), ...one.holds === null ? {} : { holds: fromJson(one.holds) as Holds }, searched: !!one.listed }));
    },
    gaps: (): Gaps => {
      const { whole } = file.prepare('select whole from state').get() as { whole: number | null };
      const files = file.prepare('select name, upto, last, passed from files order by name desc').all() as { name: string; upto: number; last: number; passed: string | null }[];
      const weekOf = (name: string) => name.slice(0, 10);
      const open = files.filter((one) => one.passed === null && one.upto < one.last);
      // The newest is read first, so what came last says nothing of what came before it.
      const last = file.prepare('select came from things where came is not null and number <= ? order by number desc limit 1').get(whole) as { came: string } | undefined;
      const { n } = file.prepare('select count(*) as n from things where missing is not null').get() as { n: number };
      return {
        ...whole === null && open[0] ? { since: new Date(Date.parse(weekOf(open[0].name)) + 7 * DAY).toISOString().slice(0, 10) } : {},
        ...last && (isOld || whole !== null && open.length) ? { behind: last.came } : {},
        damaged: [...new Set(files.filter((one) => one.passed !== null).map((one) => weekOf(one.name)))],
        leftOut: n,
      };
    },
  };
}

/** While the index is made in a new form, the one of the form before answers. */
export function wordsIn(files: IndexFiles, form: number = FORM): Index {
  /** Nothing when there is none, or when it is neither whole nor asked for as it is. */
  const asked = <T>(one: number, half: boolean, work: (look: Look) => T): T | undefined => {
    const file = files.open(one);
    try {
      file.exec('begin');
      // The writer has made the file and not yet its tables.
      if (!file.prepare('select 1 from sqlite_master').get()) return undefined;
      const { whole, any } = file.prepare('select whole, exists (select 1 from things) as "any" from state').get() as { whole: number | null; any: number };
      return whole !== null || half && any ? work(lookInto(file, one !== form)) : undefined;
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
