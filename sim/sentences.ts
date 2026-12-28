import type { Looked } from './taker.ts';
import type { openWorld } from './world.ts';

type On = ReturnType<Awaited<ReturnType<typeof openWorld>>['on']>;
/** A word that stands in no other text, and what is true of it, whatever the archive says. `row` is what of T3 it stands in, `version` counts the texts that this row had, `turn` is the one it was said in, and `text` is what was said around it. */
export type Word = { word: string; row: string; thread: string; version: number; who: string; turn: string; text: string };
/** When a row came into T3: in the area of which project its thread was, how many looks had read T3 by then, how many moves the thread had made, when it was, and when its turn was asked for. */
export type Begun = { thread: string; area: string; look: number; moves: number; at: string; asked: string };
/** `areaOf`: whose each project is, and `called` whose each name of a project. `titles`: how each thread is called. `lots`: numbers that stand beside the words, ten words to one. `unsaid`: words of T3's own that nobody said, and that no question may find. `back`: turns that the person took back. `moves`: of each thread, how many looks there had been at each of its moves, one to another folder alone too. `twice`: from when to when a clock went a second time. */
export type Truth = { words: Word[]; rows: Map<string, Begun>; lots: string[]; unsaid: string[][]; areaOf: Record<string, string>; called: Record<string, string>; titles: Record<string, string>; back: Set<string>; moves: Record<string, number[]>; twice: [string, string][] };
type Shown = { key: string; who: string; at: string; place: { outside: string }; id: { outside: string }; title: { outside: string }; project?: { outside: string }; back?: true; text: { outside: string } };
type Found = Shown & { area: string; word: string };
type Entry = { key: string; who: string; back?: true; text?: { outside: string } };
type Answer = { looked?: string; upTo?: string; reason?: string; refused?: string; results?: Shown[]; more?: boolean; entries?: Entry[]; title?: { outside: string }; next?: string; lines: string[] };
type Ask = (area: string, question: object) => Promise<Answer>;

const WORD = /\b8\d{5}\b/g;
const MOST = 50;
const MINUTE = 60_000;
/** T3 gives a thread another time with each word in it, and that alone makes its row no other thing. */
const withoutItsTime = (text: string) => text.startsWith('{"id":"threads/') ? text.replace(/(updated_?at\\?":\\?")[^"\\]*/gi, '$1') : text;
const areasOf = ({ areaOf }: Truth) => [...new Set(Object.values(areaOf))];

const plainly = (on: On): Ask => async (area, question) => ((await on.ask(area, question)).said ?? { lines: [] }) as Answer;

/** What a question for this lot finds in each area, one for each word, or nothing when nobody could answer. */
async function found(on: On, truth: Truth, lot: string, ask = plainly(on)): Promise<Found[] | undefined> {
  const all: Found[] = [];
  // An area that nothing came into has no index.
  for (const area of areasOf(truth).filter((one) => on.held(one).length)) {
    const { results, more } = await ask(area, { words: [lot], limit: MOST });
    if (!results) return undefined;
    if (more) throw new Error(`lot ${lot} has more than one answer holds`);
    all.push(...results.flatMap((one) => (one.text.outside.match(WORD) ?? []).map((word) => ({ ...one, area, word }))));
  }
  return all;
}

/** For a taker that knows of no look any more, or for a world that is opened anew. */
export function forgetLooks({ rows, moves }: Truth) {
  for (const all of Object.values(moves)) all.fill(0);
  for (const row of rows.values()) row.look = 0;
}

/** In whose area a row has to stand: a thread is of the project that it names, and anything else stays where it was begun. */
const areaFor = (truth: Truth, id: string) => id.startsWith('threads/') ? truth.areaOf[id.split('/')[2]!] : truth.rows.get(id)?.area;

/**
 * Whether nobody can tell where a row was begun. A look sees where a thread is, and T3 says how often and when it moved, but not where to.
 * So of the moves between two looks, what was said before the first and after the last is known, unless a clock showed that time twice.
 */
function isInDoubt(looks: Looked[], { rows, moves: all, twice }: Truth, id: string) {
  const begun = rows.get(id);
  if (!begun) return false;
  const { thread, look, moves, asked } = begun;
  const seenAt = (n: number) => (all[thread] ?? []).filter((at) => at <= n).length;
  const before = seenAt(looks.findLastIndex((one, n) => n < look && one.whole));
  const first = looks.findIndex((one, n) => n >= look && one.whole && one.rows.has(id));
  const after = seenAt(first < 0 ? Infinity : first);
  return after > before && (moves > before && moves < after || twice.some(([from, to]) => asked >= from && asked <= to));
}

/** An answer without what stands between its marks, and whether each quotation ends where it should. */
function outOfMarks(lines: string[]) {
  const all = lines.join('\n');
  const [, mark] = /^<<outside (\w+)>>$/m.exec(all) ?? [];
  if (mark === undefined) return { rest: all, isWhole: true };
  const [first = '', ...parts] = all.split(`<<outside ${mark}>>\n`);
  const pairs = parts.map((one) => one.split(`\n<</outside ${mark}>>`));
  return { rest: [first, ...pairs.map(([, after]) => after)].join(''), isWhole: pairs.every((one) => one.length === 2) };
}

/** Holds one computer with its store to the sentences of docs/architecture.md, "The simulator". It reads the disks, T3 and the answers, and calls nothing of the code that it judges. */
export function judge(on: On, truth: Truth) {
  const { takers } = on;
  const open = new Map<string, string>();
  /** The text that each row had when it was seen last. */
  const newest = new Map<string, string>();
  const judged = new WeakSet<Looked>();
  /** By area and key, the thing that it opened first, and by thing its key. */
  const opens = new Map<string, string>();
  const keys = new Map<string, string>();
  let turns = 0;
  let answeredFor = 0;
  let wrongs: string[] = [];
  const things = (area: string) => on.held(area).filter(({ source }) => source === 't3');
  /** What an area holds of T3, gathered again once something came: its words, and the newest text of each row. */
  const gathered = new Map<string, { upTo: string; words: Set<string>; last: ReturnType<typeof things> }>();
  const holdsNow = (area: string) => {
    const held = on.held(area);
    const upTo = `${held.length} ${held.reduce((so, { number }) => Math.max(so, number), 0)}`;
    const before = gathered.get(area);
    if (before?.upTo === upTo) return before;
    const all = held.filter(({ source }) => source === 't3');
    const now = { upTo, words: new Set(all.flatMap(({ text }) => text.match(WORD) ?? [])), last: [...new Map(all.map((one) => [`${one.place} ${one.id}`, one])).values()] };
    gathered.set(area, now);
    return now;
  };

  /** Asks, and holds the answer to the sentences that every one has to keep. */
  const ask: Ask = async (area, question) => {
    const said = await plainly(on)(area, question);
    const all = JSON.stringify(said);
    const { words: here, last } = holdsNow(area);
    for (const [word] of all.matchAll(WORD)) if (!here.has(word) && !JSON.stringify(question).includes(word)) wrongs.push(`sentence 1: ${word} is not in ${area}, and an answer there has it`);
    for (const other of areasOf(truth)) if (other !== area && all.includes(other)) wrongs.push(`sentence 1: an answer in ${area} names ${other}`);
    const { rest, isWhole } = outOfMarks(said.lines);
    const quoted = [said.title, ...(said.results ?? []).flatMap(({ title, text }) => [title, text]), ...(said.entries ?? []).map(({ text }) => text)].flatMap((one) => one?.outside.split('\n').filter((line) => line.length > 9) ?? []);
    const bare = quoted.find((line) => rest.includes(line)) ?? rest.match(WORD)?.find((word) => !JSON.stringify(question).includes(word));
    if (!isWhole || bare !== undefined) wrongs.push(`sentence 9: this stands beside the marks: ${bare ?? said.lines.join(' / ')}`);
    for (const { key, place, id } of said.results ?? []) {
      const thing = `${place.outside} ${id.outside}`;
      const [before, same] = [opens.get(`${area} ${key}`) ?? thing, keys.get(`${area} ${thing}`) ?? key];
      if (before !== thing || same !== key) wrongs.push(`sentence 7: ${key} in ${area} is ${thing}, and it was ${before !== thing ? before : same}`);
      opens.set(`${area} ${key}`, thing);
      keys.set(`${area} ${thing}`, key);
    }
    // What came by the time in the first line is in the index, so its newest text is found.
    if (said.looked === 'through' && said.results && 'words' in question && !said.more) {
      const [asked] = question.words as string[];
      for (const { id, text, came } of last) {
        if (!asked || came > said.upTo! || !text.includes(asked) || id.startsWith('messages/async-answer:')) continue;
        for (const [word] of text.matchAll(WORD)) {
          if (!truth.words.some((one) => one.word === word) || !text.includes(`${word} ${asked}`)) continue;
          answeredFor += 1;
          if (!said.results.some((one) => one.text.outside.includes(word))) wrongs.push(`sentence 6: ${word} came at ${came}, and the answer says it looked through everything up to ${said.upTo}`);
        }
      }
    }
    return said;
  };
  /** A key opens what it opened, and in another area it sounds like one that never was. `never`: how that sounds, for as long as nothing moves. */
  const opensAgain = async (one: string, never = new Map<string, string>()) => {
    const [area = '', key = ''] = one.split(' ');
    const { entries, refused, reason } = await ask(area, { read: key, exact: true });
    const [, id = ''] = opens.get(one)!.split(' ');
    if (!refused && !reason && !entries?.[0]?.text?.outside.startsWith(`{"id":${JSON.stringify(id)}`)) wrongs.push(`sentence 7: ${key} in ${area} opens something else than ${opens.get(one)}`);
    for (const other of areasOf(truth)) {
      if (other === area) continue;
      const its = await ask(other, { read: key });
      const invented = `${key.slice(0, 3)}0000000000`;
      const none = never.get(`${other} ${invented}`) ?? JSON.stringify(await ask(other, { read: invented })).replaceAll(invented, 'KEY');
      never.set(`${other} ${invented}`, none);
      if (JSON.stringify(its).replaceAll(key, 'KEY') !== none) wrongs.push(`sentence 1: ${key} of ${area} sounds in ${other} like no other: ${its.lines.join(' / ')}`);
    }
  };
  /** All pages of a conversation, by the key of one thing in it. */
  const pagesOf = async (area: string, key: string) => {
    const entries: Entry[] = [];
    let page = await ask(area, { read: key, whole: true });
    while (page.entries) {
      entries.push(...page.entries);
      if (!page.next) break;
      page = await ask(area, { next: page.next });
    }
    return entries;
  };
  let looksBefore: Looked[] = [];
  /** The texts in the store, each with its areas, and the first and the last text of each row. */
  const stored = () => {
    const texts = new Set<string>();
    const last = new Map<string, { number: number; text: string }>();
    const first = new Map<string, number>();
    const areas = new Map<string, Set<string>>();
    const twice = new Set<string>();
    const all = new Set<string>();
    for (const area of areasOf(truth)) for (const { source, place, id, number, text: whole } of on.held(area)) {
      if (source !== 't3') continue;
      if (all.has(whole)) twice.add(whole);
      all.add(whole);
      const text = withoutItsTime(whole);
      texts.add(text);
      const key = `${place} ${id}`;
      areas.set(key, (areas.get(key) ?? new Set()).add(area));
      if (number > (last.get(key)?.number ?? 0)) last.set(key, { number, text });
      first.set(id, Math.min(first.get(id) ?? Infinity, number));
    }
    return { texts, last, first, areas, twice };
  };

  const afterMove = async () => {
    const wrong: string[] = [];
    wrongs = wrong;
    // With its folder the taker lost what waited there.
    if (looksBefore !== takers.looks()) open.clear();
    looksBefore = takers.looks();
    for (const look of looksBefore) {
      if (!look.whole || judged.has(look)) continue;
      judged.add(look);
      for (const [id, { text, writing }] of look.rows) if (!writing) open.set(withoutItsTime(text), id);
    }
    for (const [id, { text, writing }] of looksBefore.at(-1)?.rows ?? []) if (!writing) newest.set(id, withoutItsTime(text));
    const { texts, areas, twice } = stored();
    const waiting = new Set(takers.waiting().map(withoutItsTime));
    for (const [text, id] of open) {
      // Of a row only the newest text counts, so one that still waited goes when the next one comes.
      const now = newest.get(id) ?? text;
      if (texts.has(text) || now !== text && (texts.has(now) || waiting.has(now))) open.delete(text);
      else if (!waiting.has(text)) wrong.push(`sentence 2: ${id} was seen, and is neither in the store nor with the taker: ${text}`);
    }
    for (const [key, all] of areas) {
      if (all.size > 1) wrong.push(`sentence 3: ${key} stands in ${[...all].join(' and ')}`);
      const area = areaFor(truth, key.slice(key.indexOf(' ') + 1));
      for (const one of all) if (area !== undefined && one !== area) wrong.push(`sentence 3: ${key} came in ${area} and stands in ${one}`);
    }
    for (const text of twice) wrong.push(`sentence 3: the store holds one thing twice: ${text}`);
    const some = await found(on, truth, truth.lots.at(-1) ?? '', ask);
    const known = [...opens.keys()];
    if (known.length) await opensAgain(known[turns++ * 7 % known.length]!);
    for (const [word, all] of Map.groupBy(some ?? [], (one) => one.word)) if (all.length > 1) wrong.push(`sentence 3: ${word} is found ${all.length} times`);
    return wrong;
  };

  /** What an answer says of a word, against what the world knows. */
  const untrue = (one: Found, { word, who, turn, text, thread, row }: Word, isRead: boolean) => {
    const { at } = truth.rows.get(row)!;
    // What was copied from another computer stands with its original, and there with the same words and the same time.
    const isOriginal = one.place.outside === 'far';
    // What seems to come from later than now is of the moment when it came in, once a clock was set back.
    const isLater = truth.twice.some(([from, to]) => at >= from && at <= to && one.at >= from && one.at < at);
    const says = (what: string, is: unknown, says: unknown) => is === says ? [] : [`${word}: ${what} is ${is}, and the archive says ${says}`];
    return [
      ...says('the writer', who, one.who),
      ...isRead ? says('that its turn was taken back', truth.back.has(turn), Boolean(one.back)) : [],
      ...isLater ? [] : says('the moment', at, one.at),
      ...isOriginal ? [] : says('the conversation', thread, one.place.outside),
      ...isOriginal ? [] : says('the row', row, one.id.outside),
      ...one.text.outside.includes(text) ? [] : says('the text', text, one.text.outside),
      // The row of a thread names only the project in which a look saw it.
      ...isOriginal || !one.title.outside && truth.moves[thread] ? [] : says('the title', truth.titles[thread], one.title.outside),
      ...one.project ? says('the area of its project', one.area, truth.called[one.project.outside]) : [],
    ];
  };

  /**
   * After a while in which nothing happened, all of T3 is in the store and is found, but for what is in doubt and is named.
   * `apart`: words that something cannot read, and threads that the disk does not give back, for sentence 13.
   */
  const atRest = async (sentence: 13 | 14, apart: string[] = []) => {
    const wrong = await afterMove();
    const looks = takers.looks();
    const { texts, last, first } = stored();
    const { trouble, waits, t3 } = takers.note();
    const named = new Set<string>((trouble.moved ?? []).map((one: { conversation: string }) => one.conversation));
    const isApart = (text: string, thread: string) => apart.some((one) => one === thread || text.includes(one));
    const waiting = new Set<string>();
    const present = takers.stands();
    const isAway = (id: string, thread: string) => named.has(thread) && isInDoubt(looks, truth, id);
    const isMissing = (id: string, thread: string, text: string) => {
      // What a thread was given stays in the area where that was, and there is no other title in these days.
      if (texts.has(text) || isApart(text, thread) || id.startsWith('threads/') && truth.moves[thread]) return false;
      if (isAway(id, thread)) waiting.add(thread);
      return !isAway(id, thread);
    };
    for (const [id, { text: whole, thread, writing }] of present.rows) {
      // What is still written comes as it is after an hour.
      if (writing && sentence === 13) continue;
      const text = withoutItsTime(whole);
      if (isMissing(id, thread, text)) wrong.push(`sentence ${sentence}: ${id} is not in the store: ${text}`);
      const latest = last.get(`${thread} ${id}`);
      if (latest && texts.has(text) && latest.text !== text) wrong.push(`sentence 11: of ${id} an older text came last`);
    }
    for (const [text, id] of open) if (!present.rows.has(id) && isMissing(id, looks.find((one) => one.rows.has(id))!.rows.get(id)!.thread, text)) wrong.push(`sentence ${sentence}: ${id} is gone in T3 and not in the store: ${text}`);
    if (sentence === 14) {
      if (!waiting.size && waits) wrong.push(`sentence 14: ${waits} bytes still wait`);
      for (const thread of named) if (!waiting.has(thread)) wrong.push(`sentence 14: ${thread} is named, and nothing of it is in doubt`);
      if (!looks.at(-1)?.whole || Math.abs(Date.parse(on.now()) - Date.parse(t3)) > 2 * MINUTE) wrong.push(`sentence 14: it is ${on.now()}, and the last look went through T3 at ${t3}`);
    }

    const all: Found[] = [];
    for (const lot of truth.lots) {
      const some = await found(on, truth, lot, ask);
      // The words of one text may stand beside two lots.
      if (some) all.push(...some.filter((one) => !all.some(({ word, area, id }) => word === one.word && area === one.area && id.outside === one.id.outside)));
      else wrong.push(`sentence ${sentence}: nobody answers`);
    }
    for (const words of truth.unsaid) for (const area of areasOf(truth).filter((one) => on.held(one).length)) {
      const { results = [] } = await ask(area, { words });
      for (const { who, id } of results) wrong.push(`T3 wrote ${id.outside} itself, and the archive says ${who}`);
    }
    const byWord = Map.groupBy(all, (one) => one.word);
    for (const [row, words] of Map.groupBy(truth.words, (one) => one.row)) {
      const { thread } = words[0]!;
      const seen = [...looks.filter(({ whole }) => whole), present].flatMap(({ rows }) => rows.get(row)?.writing === false ? [rows.get(row)!.text] : []);
      const due = Math.max(-1, ...words.filter(({ word }) => seen.some((text) => text.includes(word))).map(({ version }) => version));
      const stands = words.filter(({ word }) => byWord.has(word));
      const version = Math.max(-1, ...stands.map((one) => one.version));
      const isRead = !words.some(({ word }) => isApart(word, thread));
      const isDue = due >= 0 && isRead && !isAway(row, thread);
      if (isDue && version >= 0 && version < due) wrong.push(`sentence 11: ${row} is found with an older text than its newest`);
      if (isDue && version < 0) wrong.push(`sentence ${sentence}: ${words.filter((one) => one.version === due).map(({ word }) => word).join()} of ${row} is not found`);
      if (stands.some((one) => one.version !== version)) wrong.push(`sentence 3: two texts of ${row} are found`);
      if (version >= 0 && words.filter((one) => one.version === version).some(({ word }) => !byWord.has(word))) wrong.push(`sentence ${sentence}: a part of ${row} is not found`);
      for (const word of stands) {
        const its = byWord.get(word.word)!;
        if (its.length > 1) wrong.push(`sentence 3: ${word.word} is found ${its.length} times`);
        wrong.push(...its.flatMap((one) => untrue(one, word, isRead)));
      }
    }
    const never = new Map<string, string>();
    for (const one of opens.keys()) await opensAgain(one, never);
    // A conversation is read whole once, by the first of its keys, and its words stand there with the same writers.
    for (const [place, one] of new Map([...opens].map(([one, thing]) => [`${one.split(' ')[0]} ${thing.split(' ')[0]}`, one]))) {
      const [area = '', key = ''] = one.split(' ');
      for (const { who, text } of await pagesOf(area, key)) for (const [word] of (text?.outside ?? '').matchAll(WORD)) {
        const its = truth.words.find((one) => one.word === word)?.who;
        if (its !== who && !place.endsWith(' far')) wrong.push(`sentence 10: the writer of ${word} is ${its}, and a page says ${who}`);
      }
    }
    return { wrong: [...new Set(wrong)], found: byWord, between: waiting.size };
  };

  /** The messages of a thread that one look found new came in the order in which T3 has them. Only of a day in which nothing broke, for what is put aside once comes later. */
  const inOrder = () => {
    const { first } = stored();
    const seen = new Set<string>();
    return takers.looks().filter(({ whole }) => whole).flatMap(({ rows }) => {
      const news = [...rows].filter(([id, { writing }]) => id.startsWith('messages/') && !writing && !seen.has(id) && first.has(id));
      for (const [id] of news) seen.add(id);
      return [...Map.groupBy(news, ([id, { thread }]) => `${thread} ${truth.rows.get(id)?.area}`).values()].flatMap((all) => all.flatMap(([id], n) => n && first.get(id)! < first.get(all[n - 1]![0])! ? [`the order: ${id} came before ${all[n - 1]![0]}`] : []));
    });
  };
  return { afterMove, atRest, inOrder, /** So often a word had to be found, for it came before the time in the first line. */ answeredFor: () => answeredFor };
}

const withoutTimes = (all: unknown) => JSON.stringify(all).replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, 'then');
/** The whole archive: what lies in it, and what it answers for each lot. */
export async function archiveOf(on: On, truth: Truth) {
  const held = areasOf(truth).flatMap((area) => on.held(area).map((one) => ({ area, ...one })));
  const answers = [];
  for (const lot of truth.lots) answers.push(...(await found(on, truth, lot))!);
  return { held, answers };
}
/** The same without its times. What remains of a row is the order in which its texts came. */
export function timeless({ held, answers }: Awaited<ReturnType<typeof archiveOf>>) {
  const rows = Map.groupBy(held, ({ area, place, id }) => `${area} ${place} ${id}`);
  return {
    held: [...rows].map(([key, all]) => `${key} ${withoutTimes(all.map(({ computer, project, text, holds }) => ({ computer, project, text, holds })))}`).toSorted(),
    answers: answers.map(({ word, area, who, back, project, text }) => withoutTimes({ word, area, who, back, project, text })).toSorted(),
  };
}
