import { createHash } from 'node:crypto';
import { areaOf, bringersOf, KINDS, mayBring, mayRead } from '../../both/areas/offers.ts';
import { ordered } from '../../both/answers/offers.ts';
import { ENDED, type Answer, type Answered, type Areas, type FilePart, type Helper, type HelperLines, type ListsAsked, type ListsLine, type Opens, type Order, type Question, type Reported, type Safe, type Said, type Thing, type Told, type WriterLine } from '../../both/line/offers.ts';
import type { Log } from '../../both/faults/offers.ts';
import { restAfter, type Clock } from '../../both/time/offers.ts';
import { bringerFrom, heardFrom, keepCounting, type Beat, type Meaning, type Standing } from '../answering/offers.ts';
import { MODEL, type MeaningModel } from '../search/offers.ts';

const LATE = 5_000;
/** So many questions of one area are answered at the same time, each by its own reader. */
const READERS = 3;
/** How long a reader may be at one question. */
const HELD = 30_000;
const STILL = 60_000;
/** The writer reads each register through before it says anything, which grows with the archive. */
const START = 10 * 60_000;
const PAUSE = 5_000;
/** So often in a row a copy that ends the writer is asked for again soon. */
const TRIES = 3;
/** After so many steps of the index in a row, as when it is made in a new form, each next one waits as long as the one before took, up to `REST`, for others need the disk too. */
const AT_ONCE = 20;
const REST = 1_000;
/** Deliveries that come close together are read for the search at once. */
const SOON = 1_000;
const QUIET = 2 * 60_000;
/** How long an answer waits that came too late. */
const KEPT = 2 * 60_000;
/** How long somebody waits for the lists of an older archive before they hear that those are not done. */
const ON_LISTS = 20_000;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** Deliveries that may wait for the writer. */
const QUEUE = 100;
/** So many things in a row that end the writer, and the delivery stops: the fault may lie elsewhere. */
const TOO_MANY = 5;

/** Runs what it is given one after the other, so an end of a program is over the one line it was at. */
function inTurn() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>) => {
    const mine = last.then(work, work);
    last = mine;
    return mine;
  };
}

/** Lets so many run at the same time as there are seats, the others in the order in which they came. The lowest free seat is taken first. */
function seatsFor(most: number) {
  const free = Array.from({ length: most }, (_, seat) => seat);
  const waiting: ((seat: number) => void)[] = [];
  return async <T>(work: (seat: number) => Promise<T>) => {
    const seat = await (free.length ? free.shift()! : new Promise<number>((got) => { waiting.push(got); }));
    try {
      return await work(seat);
    } finally {
      const next = waiting.shift();
      if (next) next(seat);
      else {
        free.push(seat);
        free.sort((a, b) => a - b);
      }
    }
  };
}

/** So long what the writer last said of a copy counts. A computer beats each minute. */
const LOOKED = 3 * 60_000;
type NoAnswer = 'late' | 'not-allowed' | 'not-set-up' | 'broken' | 'failed';
type Caller = { computer: string };
type Refused = { said: 'no-key' } | { said: 'key-taken-back'; at: string };
type Reading = { turn: ReturnType<typeof seatsFor>; seats: { reader?: Helper; quiet?: () => void }[] };

/** What the program at the network does: it knows who may, and hands the rest on. It has no way to a file of the archive, and it answers nobody before the writer has told it who may. Without a `model` nothing is searched by meaning. */
export async function makeStore({ clock, helpers, log, model, readers = READERS }: { clock: Clock; helpers: HelperLines; log: Log; model?: MeaningModel; readers?: number }) {
  const endSilent = (kind: WriterLine['do'] | 'start', ms: number) => {
    log.say(`the writer was silent and was ended at ${kind}, after seconds`, ms / 1000);
    helpers.writer.end();
  };
  /** A program that stands still over a line is ended. Each writer has for its start what the first one has, and `ms` only from its first word on. */
  const within = async (helper: Helper, line: unknown, ms: number) => {
    const isWriter = helper === helpers.writer;
    let isOver = false;
    let stop = clock.later(isWriter ? START : ms, () => isWriter ? endSilent('start', START) : helper.end());
    try {
      const answer = helper.ask(line);
      if (isWriter) {
        void helpers.writer.spoken().then(() => {
          if (isOver) return;
          stop();
          stop = clock.later(ms, () => endSilent((line as WriterLine).do, ms));
        });
      }
      return await answer;
    } finally {
      isOver = true;
      stop();
    }
  };

  let known: Told = { cards: [], unread: [], unknown: [], computers: [], heard: {}, isSetUp: false };
  let knownAt = 0;
  for (;;) {
    const stop = clock.later(START, () => endSilent('start', START));
    const first = await helpers.told((said) => {
      known = said;
      knownAt = Date.parse(clock.now());
    });
    stop();
    if (first !== ENDED) break;
    await new Promise<void>((done) => { clock.later(PAUSE, done); });
  }

  /** The text goes in by itself, for one more copy of it would be the longest thing in this program's memory. */
  const sumOf = (computer: string, { text, ...about }: Thing) => createHash('sha256').update(JSON.stringify([computer, about])).update(text).digest('hex');

  /** Whose key this is, by its public half. */
  const callerOf = (key: string | undefined): Caller | Refused => {
    const found = known.computers.find((one) => one.key === key);
    if (!found) return { said: 'no-key' };
    return found.takenBack === undefined ? { computer: found.name } : { said: 'key-taken-back', at: found.takenBack };
  };

  const toWriter = inTurn();
  let queued = 0;
  const writer = async (line: WriterLine, ms = STILL) => {
    const said = await within(helpers.writer, line, ms);
    return said === ENDED ? within(helpers.writer, line, ms) : said;
  };
  /** The things over which the writer ended twice, and whether something has gone through since, in this delivery. */
  const doubted = new Map<string, boolean>();
  const aside = new Set<string>();
  const putAside = (sum: string) => {
    doubted.delete(sum);
    aside.add(sum);
    clock.later(DAY, () => aside.delete(sum));
  };

  /** One file at a time, and what waits for the writer goes between two of them. Then the search is asked, for it may have put something off. */
  const tidy = () => {
    // A copy that is being made is not held up.
    if (isCopying) return void clock.later(PAUSE, tidy);
    void toWriter(() => writer({ do: 'tidy' })).then((said) => { if (said === 'packed') return tidy(); clock.later(HOUR, tidy); indexSoon(); });
  };
  clock.later(HOUR, tidy);

  /** The same for the copy of the night. The writer says how long until it is to be asked again. */
  let isCopying = false;
  let tries = 0;
  const copy = () => {
    isCopying = true;
    void toWriter(async () => {
      // Not at once a second time, as other lines are: the next writer begins the copy anew, and every end has to count.
      const said = await within(helpers.writer, { do: 'copy' } satisfies WriterLine, STILL);
      if (said === 'back') await anew();
      return said;
    }).then((said) => {
      if (said === 'more' || said === 'back') return copy();
      isCopying = false;
      const isSoon = said === ENDED && ++tries < TRIES;
      if (!isSoon) tries = 0;
      awaited = clock.later(typeof said === 'number' ? said : isSoon ? PAUSE : HOUR, copy);
    });
  };
  let awaited = clock.later(HOUR, copy);
  /** The person waits for it. */
  const copyNow = () => {
    if (isCopying) return;
    awaited();
    copy();
  };

  /** One step at a time, and what waits for the writer goes between two of them. */
  let indexing = false;
  let steps = 0;
  let isFull = false;
  /** For the one step that the writer said would take long, and no other. */
  let long: number | undefined;
  const index = () => {
    let began = '';
    void toWriter(() => {
      began = clock.now();
      return long === undefined ? writer({ do: 'index' }) : writer({ do: 'index', within: long }, STILL + long);
    }).then((said) => {
      long = undefined;
      if (typeof said === 'object') {
        long = (said as { takes: number }).takes;
        return index();
      }
      isFull = said === 'full';
      if (said === 'more') return void (++steps > AT_ONCE ? clock.later(restAfter(began, clock.now(), REST), index) : index());
      if (said !== 'done') return void clock.later(PAUSE, index);
      [indexing, steps] = [false, 0];
      meaning?.soon();
      smallerSoon();
    });
  };
  /** Behind everything else: a step of making pictures smaller, and then as long a rest as a picture took. */
  let resting = () => {};
  let isAsking = false;
  let began: string | undefined;
  /** So many steps in a row ended the writer. It may read a piece over which it ends, so it is not asked for ever. */
  let ends = 0;
  /** Until when the rest after a picture goes, which nothing cuts short. */
  let restsTill = 0;
  const smaller = () => {
    if (isCopying || indexing || queued || known.isBroken) return void (resting = clock.later(PAUSE, smaller));
    isAsking = true;
    void toWriter(() => within(helpers.writer, { do: 'smaller' } satisfies WriterLine, STILL)).then((said) => {
      isAsking = false;
      ends = said === ENDED ? ends + 1 : 0;
      if (ends === TRIES) return;
      if (said === 'busy') {
        began ??= clock.now();
        return void (resting = clock.later(SOON, smaller));
      }
      const rest = Math.max(REST, began === undefined ? 0 : Date.parse(clock.now()) - Date.parse(began));
      began = undefined;
      restsTill = said === 'more' ? Date.parse(clock.now()) + rest : 0;
      resting = clock.later(said === 'more' ? rest : HOUR, smaller);
    });
  };
  /** What came in just now goes first, so it is looked for without a wait of an hour. */
  const smallerSoon = () => {
    if (isAsking || began !== undefined || ends === TRIES || Date.parse(clock.now()) < restsTill) return;
    resting();
    resting = clock.later(SOON, smaller);
  };
  const indexSoon = () => {
    if (indexing) return;
    indexing = true;
    clock.later(SOON, index);
  };
  const meaning = model && keepCounting({ clock, model, told: () => known.meaning, isBusy: () => isCopying || indexing || known.isBroken === true, writer: (line) => toWriter(() => writer(line)) });
  indexSoon();

  const since = clock.now();
  /** What each computer said last of how far it is, also before this start. */
  const beats = new Map<string, Reported>(Object.entries(known.heard));
  const standingIn = (area: string, meaning?: Meaning): Standing => ({ since, ...isFull ? { noRoom: true } : {}, ...meaning ? { meaning } : {}, collections: [...beats.values()].flatMap(({ collections = [] }) => collections.filter((one) => one.area === area).map(({ id, name }) => ({ id, name }))), bringers: bringersOf(known.cards, area).map((name) => bringerFrom(name, area, beats.get(name), known.computers.some((one) => one.name === name && one.takenBack === undefined), !known.computers.some((one) => one.name === name))) });

  /** Answers that came too late, or are still being looked for, by who asks and what. */
  const late = new Map<string, Promise<Answer | NoAnswer>>();
  /** How many wait for this answer now. */
  const waiting = new Map<string, number>();
  const readings = new Map<string, Reading>();
  /** Other files stand in the place of the archive once the writer has started again. Whatever was known of the ones before is forgotten, and no program holds them open. */
  const anew = async () => {
    helpers.writer.end();
    await writer({ do: 'look' });
    for (const { seats } of readings.values()) for (const seat of seats) seat?.reader?.end();
    late.clear();
    beats.clear();
    for (const [name, said] of Object.entries(known.heard)) beats.set(name, said);
    indexSoon();
  };
  const readingOf = (area: string) => {
    const reading = readings.get(area) ?? { turn: seatsFor(readers), seats: [] };
    readings.set(area, reading);
    return reading;
  };

  /** One set of lists at a time, for whoever asks for the same. What nobody fetches is kept for a while, and then they are written anew. */
  let lists: { same: string; said: Promise<unknown>; isDone: boolean } | undefined;
  const writeLists = async ({ folder, from, to, withApart }: ListsAsked, zone: string, upTo: number): Promise<Answer | 'failed'> => {
    const asked = { folder, from, to, withApart };
    const same = JSON.stringify(asked);
    if (lists && lists.same !== same && !lists.isDone) return ordered({ ordered: 'other lists under way' }, clock.now(), zone);
    if (lists?.same !== same) {
      const areas = [...known.unread.map(({ area }) => area), ...known.cards.map(({ name }) => name)];
      const mine = { same, said: helpers.lists.ask({ ...asked, areas, zone, upTo, whose: Object.assign({}, ...Object.values(known.whose ?? {})) as Areas } satisfies ListsLine), isDone: false };
      lists = mine;
      void mine.said.then(() => {
        mine.isDone = true;
        helpers.lists.end();
        clock.later(KEPT, () => { if (lists === mine) lists = undefined; });
      });
    }
    const mine = lists;
    let stop = () => {};
    const waited = new Promise<'more'>((done) => { stop = clock.later(ON_LISTS, () => done('more')); });
    const said = await Promise.race([mine.said, waited]);
    stop();
    if (said === 'more') return ordered({ ordered: 'lists under way' }, clock.now(), zone);
    if (lists === mine) lists = undefined;
    return said === ENDED ? 'failed' : said as Answer;
  };

  /** The file is looked at first, for nothing changes when it is not the right one. */
  const takeModel = async (meaning: ReturnType<typeof keepCounting>, { on }: { on: string }, { means, file = '', zone }: Extract<Order, { order: 'meaning' }>): Promise<Answer | 'failed'> => {
    const came = await meaning.take(file);
    if (came !== 'here') return ordered(came === 'another' ? { ordered: 'another model', file, needs: MODEL } : { ordered: 'no model', on, file, why: came === 'full' ? 'full' : 'none' }, clock.now(), zone);
    if (await toWriter(() => writer({ do: 'means', means })) === ENDED) return 'failed';
    meaning.anew();
    return ordered({ ordered: 'means', on, means }, clock.now(), zone);
  };

  return {
    callerOf,
    life: () => known.life,
    /** A night is named only while the writer looked for its copy a short while ago. The line of each beat has it look again. */
    safe: (): Safe | undefined => {
      const age = Date.parse(clock.now()) - knownAt;
      if (known.safe?.upTo === undefined || age >= 0 && age <= LOOKED) return known.safe;
      const { begun, gap } = known.safe;
      return { begun, gap };
    },
    /** Those of these marks whose folder is gone. A writer that says nothing of them has lost none. */
    lacks: (marks: string[]) => marks.filter((mark) => known.marks?.includes(mark) === false),
    /** What the person said of the older archive on this computer. */
    whose: (computer: string) => known.whose?.[computer],
    isBroken: () => known.isBroken === true,
    cardsChanged: () => toWriter(() => writer({ do: 'look' })),
    /** One answer for each thing, or why this key brings nothing. Whatever is `failed` or `later` is brought again. */
    bring: async (key: string | undefined, things: Thing[]): Promise<Answered[] | Refused> => {
      if (queued >= QUEUE) return things.map(() => ({ said: 'later' }));
      queued += 1;
      try {
        return await toWriter(async () => {
          // This key may have been taken back while the delivery waited, and the computer may have another by now.
          const caller = callerOf(key);
          if (!('computer' in caller)) return caller;
          const { computer } = caller;
          const all = things.map((thing) => ({ thing, sum: sumOf(computer, thing), answer: { said: 'failed' } as Answered }));
          const answers = () => all.map(({ sum, answer }) => aside.has(sum) ? { said: 'aside' as const } : answer);
          const sound = all.filter(({ sum }) => !aside.has(sum));
          // All of them at once, for the disk takes as long over one as over all. When the writer ends over them, each goes alone, and then it shows which one it was.
          if (sound.length > 1 && !sound.some(({ sum }) => doubted.has(sum))) {
            const said = await within(helpers.writer, { do: 'take', computer, things: sound.map(({ thing }) => thing) } satisfies WriterLine, STILL);
            if (said !== ENDED) {
              for (const [n, answer] of (said as Answered[]).entries()) sound[n]!.answer = answer;
              return answers();
            }
          }
          // Only what goes through in this delivery counts: a disk freed once may be full again.
          for (const sum of doubted.keys()) doubted.set(sum, false);
          /** False when the writer ended over it. */
          const give = async (one: typeof all[number]) => {
            const said = await writer({ do: 'take', computer, things: [one.thing] });
            if (said === ENDED) return false;
            doubted.delete(one.sum);
            [one.answer] = said as [Answered];
            return true;
          };
          // What is doubted goes last, so that it cannot hold back what stands behind it.
          // Among the doubted, the longest untried goes first.
          const order = [...doubted.keys()];
          const last = all.filter(({ sum }) => doubted.has(sum)).toSorted((a, b) => order.indexOf(a.sum) - order.indexOf(b.sum));
          let failed = 0;
          for (const one of [...all.filter((one) => !last.includes(one)), ...last]) {
            if (aside.has(one.sum)) continue;
            const passed = doubted.get(one.sum);
            if (!await give(one)) {
              if (passed) putAside(one.sum);
              else {
                doubted.delete(one.sum);
                doubted.set(one.sum, false);
                failed += 1;
                if (failed === TOO_MANY) break;
              }
            } else if (one.answer.said === 'here') {
              // What was refused was never taken, so it says nothing about the writer.
              failed = 0;
              for (const sum of doubted.keys()) doubted.set(sum, true);
            }
          }
          // Something went through, so what is doubted is tried once more: a full disk may have been freed.
          for (const one of all) if (!aside.has(one.sum) && doubted.get(one.sum) && !await give(one)) putAside(one.sum);
          return answers();
        });
      } finally {
        queued -= 1;
        indexSoon();
      }
    },
    /** How much of the file is there, now that this part came. */
    file: async (key: string | undefined, part: FilePart): Promise<Said> => {
      if (queued >= QUEUE) return { said: 'later' };
      queued += 1;
      try {
        return await toWriter(async () => {
          const caller = callerOf(key);
          if (!('computer' in caller)) return caller;
          const said = await writer({ do: 'part', computer: caller.computer, part });
          return said === ENDED ? { said: 'failed' } : said as Said;
        });
      } finally {
        queued -= 1;
      }
    },
    /** What this computer may do here. Whether there is any other area, it does not hear. */
    opens: (computer: string): Opens => {
      const areas = known.cards.map(({ name }) => name);
      return {
        brings: areas.map((area) => ({ area, kinds: [...KINDS].filter((kind) => mayBring(known.cards, computer, area, kind)) })).filter(({ kinds }) => kinds.length),
        reads: areas.filter((area) => mayRead(known.cards, computer, area)),
      };
    },
    heard: (computer: string, beat: Beat) => {
      const said = heardFrom(beats.get(computer), clock.now(), beat);
      beats.set(computer, said);
      void toWriter(() => writer({ do: 'heard', computer, said })).then((noted) => { if (noted === 'no index') indexSoon(); });
    },
    /** A word of the person, which the writer looks at. */
    order: async (computer: string, order: Order): Promise<Answer | 'failed'> => {
      const said = await toWriter(() => writer({ do: 'order', computer, order, ...meaning ? { model: meaning.is() } : {} }));
      if (order.order === 'restore' && order.at !== undefined) copyNow();
      const { ordered: came, upTo } = (said === ENDED ? {} : said) as { ordered?: string; upTo?: number };
      if (order.order === 'meaning' && order.yes && meaning) {
        if (came === 'model may come') return takeModel(meaning, said as { on: string }, order);
        if (came === 'means') meaning.anew();
      }
      if (came === 'counts') meaning?.anew();
      if (order.order === 'older lists' && came === 'lists may begin') return writeLists(order, order.zone, upTo!);
      return said === ENDED ? 'failed' : said as Answer;
    },
    /** Whoever hears `late` may ask the same again, and gets what was found meanwhile. */
    ask: async (computer: string, question: Question): Promise<Answer | NoAnswer> => {
      const { area } = question;
      if (known.isBroken) return 'broken';
      if (!known.isSetUp) return 'not-set-up';
      const leave = mayRead(known.cards, computer, area);
      if (!leave) return 'not-allowed';
      const same = JSON.stringify([computer, question]);
      const reading = readingOf(areaOf(leave));
      let isLate = false;
      let tooLate = () => {};
      const lateness = new Promise<'late'>((done) => { tooLate = () => done('late'); });
      const stop = clock.later(LATE, () => { isLate = true; tooLate(); });
      const look = () => {
        // Asked at once, so that whoever waits for a reader does not wait for it as well.
        const meant = meaning?.of(question.question);
        return reading.turn(async (n) => {
          const seat = reading.seats[n] ??= {};
          seat.quiet?.();
          try {
            // Whoever asked again while it waited keeps its place.
            if (isLate && !waiting.get(same)) return 'late';
            // The card may have changed while the question waited.
            const still = mayRead(known.cards, computer, area);
            if (!still) return 'not-allowed';
            const reader = seat.reader = helpers.reader(still, n);
            const line = { ...question, computer, card: known.cards.find(({ name }) => name === area), standing: standingIn(area, await meant) };
            let said = await within(reader, line, HELD);
            if (said === ENDED && (!isLate || waiting.get(same))) said = await within(reader, line, HELD);
            return said === ENDED ? 'failed' : said as Answer;
          } finally {
            seat.quiet = clock.later(QUIET, () => seat.reader?.end());
          }
        });
      };
      const answered = late.get(same) ?? look();
      waiting.set(same, (waiting.get(same) ?? 0) + 1);
      try {
        const said = await Promise.race([answered, lateness]);
        if (said !== 'late') late.delete(same);
        else if (!late.has(same)) {
          late.set(same, answered);
          const forget = () => { if (late.get(same) === answered) late.delete(same); };
          void answered.then((found) => { if (typeof found === 'string') forget(); else clock.later(KEPT, forget); }, forget);
        }
        return said;
      } finally {
        stop();
        const left = waiting.get(same)! - 1;
        if (left) waiting.set(same, left); else waiting.delete(same);
      }
    },
  };
}
export type Store = Awaited<ReturnType<typeof makeStore>>;
