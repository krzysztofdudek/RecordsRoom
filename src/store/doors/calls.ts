import type { Log } from '../../both/faults/offers.ts';
import { nobody } from '../../both/answers/offers.ts';
import { areasFrom, beatFrom, collectionsFrom, FINDS_ROOM, LONGEST_MESSAGE, marksFrom, messageFrom, namedBy, orderFrom, partFrom, questionFrom, thingsFrom, TO_A_MESSAGE, troubleFrom, type Said, type Trouble } from '../../both/line/offers.ts';
import type { Clock } from '../../both/time/offers.ts';
import type { Store } from '../app/store.ts';

/** Lines open at once that have shown no key the store knows. Those at the door for this computer alone are counted for themselves. When one more comes, the oldest goes, and at the door for others the oldest of the address that has the most. */
const STRANGERS = 100;
/** The same from one address, so that nobody there takes the place of another computer that is about to show its key. */
const OF_AN_ADDRESS = 20;
/** The same for the lines of one computer. */
const OF_A_COMPUTER = 20;
/** How long a line may take to show such a key. */
const TO_SHOW_A_KEY = 10_000;
/** The bytes of all long messages that are coming in or wait for their answer. */
const AT_ONCE = LONGEST_MESSAGE;
/** The longest of each message, in bytes. There are no others. */
const MESSAGES: ReadonlyMap<string, number> = new Map([['beat', 64 * 1024], ['bring', LONGEST_MESSAGE], ['file', FINDS_ROOM], ['ask', 64 * 1024], ['order', 64 * 1024]]);
/** How far a computer's clock may be off. */
const FAR = 5 * 60_000;

/** What one line hears of its message. After the `last` one it is ended. */
export type Reply = { said: Said; last: boolean };
/** A line from outside, whoever is at the other end. `shows` the public half of a key once it was proved. `message` gives null when nobody is left to hear, and `read` gives `cut` when the line broke before the whole text was there. */
export type OpenLine = { shows(key: string | undefined): void; message(path: string, length: number, read: () => Promise<{ text: string } | 'cut'>): Promise<Reply | null>; closed(): void };

/** How the store is called from outside: what each line may do, and what it hears. */
export function callsDoor({ store, clock, log }: { store: Store; clock: Clock; log: Log }) {
  let count = 0;
  let held = 0;
  /** The computers with a delivery under way: one each, also when its line has gone, so that nobody fills the row before the writer. */
  const bringing = new Set<string>();
  /** By the address from which they come. Those of the store's own computer have none. */
  const strangers = new Map<string | undefined, Set<() => void>>();
  const known = new Map<string, Set<() => void>>();
  /** The line on which each computer said last what time it is there, how far its clock was ahead, and what trouble it has. */
  const beats = new Map<string, { line: number; ahead: number; trouble?: Trouble; end(): void }>();

  const take = async (computer: string, line: number, end: () => void, key: string | undefined, name: string, text: string): Promise<Reply> => {
    const fields = messageFrom(text);
    if (name === 'ask') {
      const question = questionFrom(fields);
      if (!question) return { said: { said: 'no-message' }, last: false };
      const { area, zone } = question;
      const answer = await store.ask(computer, question);
      return { said: { said: 'answered', answer: typeof answer !== 'string' ? answer : { area, ...nobody(answer === 'not-allowed' ? { reason: answer, area } : { reason: answer }, zone) } }, last: false };
    }
    if (name === 'order') {
      const order = orderFrom(fields);
      if (!order) return { said: { said: 'no-message' }, last: false };
      const answer = await store.order(computer, order);
      return { said: answer === 'failed' ? { said: answer } : { said: 'answered', answer }, last: false };
    }
    // Who said it is known, and nothing of it can be noted. A computer keeps what it has until it is heard again.
    if (store.isBroken()) return { said: { said: 'later' }, last: false };
    if (name === 'beat') {
      const before = beats.get(computer);
      if (before && line < before.line) return { said: { said: 'beat-first' }, last: true };
      const moment = beatFrom(fields);
      if (moment === null) return { said: { said: 'no-message' }, last: false };
      if (before && before.line !== line) before.end();
      const [ahead, trouble] = [moment - Date.parse(clock.now()), troubleFrom(fields)];
      beats.set(computer, { line, ahead, trouble, end });
      const { why, since } = trouble?.t3 ?? {};
      store.heard(computer, { ahead, isOff: Math.abs(ahead) > FAR, areas: areasFrom(fields, store.life()), collections: collectionsFrom(fields), ...why ? { t3: { ...since === undefined ? {} : { since }, ...why === 'changed' ? { changed: true } : {} } } : {}, ...trouble?.stays ? { stays: trouble.stays } : {} });
    }
    const beat = beats.get(computer);
    // A newer line spoke while this came in. A late copy of an older text would become the newest one of its file.
    if (beat?.line !== line) return { said: { said: 'beat-first' }, last: false };
    const opens = name === 'beat' && Array.isArray(fields.areas) ? { opens: store.opens(computer) } : {};
    if (Math.abs(beat.ahead) > FAR) return { said: { said: 'clock-off', ahead: beat.ahead, ...opens }, last: false };
    if (name === 'beat') {
      const [life, safe, lacks, whose] = [store.life(), store.safe(), store.lacks(marksFrom(fields)), store.whose(computer)];
      return { said: { said: 'heard', ...life === undefined ? {} : { life }, ...safe === undefined ? {} : { safe }, ...lacks.length ? { lacks } : {}, ...whose ? { whose } : {}, ...opens }, last: false };
    }
    if (name === 'file') {
      const part = partFrom(fields);
      const said = part ? await store.file(key, part) : { said: 'no-message' as const };
      return { said, last: said.said === 'no-key' || said.said === 'key-taken-back' };
    }
    const all = thingsFrom(fields);
    if (!all) return { said: { said: 'no-message' }, last: false };
    // Nothing may be waited for between the look at the beat and this call: it takes the delivery's place in the row.
    const answers = await store.bring(key, all.filter((one) => typeof one !== 'string'));
    if (!Array.isArray(answers)) return { said: answers, last: true };
    return { said: { said: 'taken', things: all.map((one) => typeof one === 'string' ? { said: one } : answers.shift()!) }, last: false };
  };

  return {
    troubleOf: (computer: string) => beats.get(computer)?.trouble,
    /** `end` closes the line. `from` is the address at the other end, or nothing at the door for this computer alone. */
    open: (end: () => void, from?: string): OpenLine => {
      const line = ++count;
      const its = strangers.get(from) ?? new Set();
      let among = its;
      let key: string | undefined;
      let busy = false;
      let over = false;
      let stop = () => {};
      const goes = () => {
        among.delete(leave);
        if (!its.size && strangers.get(from) === its) strangers.delete(from);
      };
      const closed = () => {
        over = true;
        stop();
        goes();
      };
      const leave = () => {
        closed();
        end();
      };
      const within = (ms: number) => {
        stop();
        if (!over) stop = clock.later(ms, leave);
      };
      /** `kept`: the line on which a computer says how it is, for one that asks is not worth more. */
      const join = (others: Set<() => void>, most: number, kept?: () => void) => {
        goes();
        among = others.add(leave);
        if (among.size > most) [...among].find((one) => one !== kept)!();
      };
      join(its, from === undefined ? STRANGERS : OF_AN_ADDRESS);
      strangers.set(from, its);
      const others = [...strangers].flatMap(([at, all]) => at === undefined ? [] : [all]).toSorted((a, b) => b.size - a.size);
      if (from !== undefined && others.reduce((so, { size }) => so + size, 0) > STRANGERS) [...others[0]!][0]!();
      within(TO_SHOW_A_KEY);
      return {
        closed,
        shows: (shown) => {
          key = shown;
          const caller = store.callerOf(key);
          if (over || !('computer' in caller)) return;
          const others = known.get(caller.computer) ?? new Set();
          known.set(caller.computer, others);
          join(others, OF_A_COMPUTER, beats.get(caller.computer)?.end);
          within(TO_A_MESSAGE);
        },
        message: async (path, length, read) => {
          const caller = store.callerOf(key);
          // Before anything that was sent is looked at, so that it makes no difference.
          if (!('computer' in caller)) return { said: caller, last: true };
          // One at a time. No computer of ours sends the next before it has its answer.
          if (busy) {
            leave();
            return null;
          }
          within(TO_A_MESSAGE);
          const named = namedBy(path);
          if ('said' in named) return { said: named, last: named.said === 'no-message' };
          const most = MESSAGES.get(named.name);
          if (!most || !length) return { said: { said: 'no-message' }, last: true };
          if (length > most) return { said: { said: 'too-long' }, last: true };
          const brings = named.name === 'bring' || named.name === 'file';
          if (brings && beats.get(caller.computer)?.line !== line) return { said: { said: 'beat-first' }, last: false };
          const long = length > FINDS_ROOM ? length : 0;
          if (brings && bringing.has(caller.computer) || held + long > AT_ONCE) return { said: { said: 'later' }, last: false };
          busy = true;
          held += long;
          if (brings) bringing.add(caller.computer);
          try {
            const came = await read();
            stop();
            if (came === 'cut') return null;
            // The key may have been taken back since the message began.
            const still = store.callerOf(key);
            return 'computer' in still ? await take(still.computer, line, leave, key, named.name, came.text) : { said: still, last: true };
          } catch {
            // Any fault. The caller and the log hear that there was one, and not its words.
            log.say('a call failed');
            return { said: { said: 'failed' }, last: false };
          } finally {
            held -= long;
            if (brings) bringing.delete(caller.computer);
            busy = false;
            within(TO_A_MESSAGE);
          }
        },
      };
    },
  };
}
export type Calls = ReturnType<typeof callsDoor>;
