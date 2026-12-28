import type { Thing } from '../../../../src/both/line/domain/lines.ts';
import { answerFrom, askOf, beatOf, deliveryOf, LONGEST_MESSAGE, orderOf, partOf, pathOf, PATIENCE, TO_A_MESSAGE, type Said } from '../../../../src/both/line/domain/messages.ts';
import type { Heard, StoreLine } from '../../../../src/both/line/ports/store-line.ts';
import type { Clock } from '../../../../src/both/time/offers.ts';

/** The store's end of the network. `end` closes a line from there. */
export type StoreEnd = { open(end: () => void, from?: string): { shows(key: string | undefined): void; message(path: string, length: number, read: () => Promise<{ text: string } | 'cut'>): Promise<{ said: Said; last: boolean } | null>; closed(): void } };
/**
 * What the network does to the next message. `refused`, `no way there` and `no such name`: no line opens. `wrong key`:
 * somebody else answers. `before`: cut in the middle of the message. `after`: cut in front of the answer. `half`: cut in the
 * middle of the answer. `garbled`: an answer that is none. `lost`: it is under way when the computer gives up, and
 * comes in when `arrive` is called. `slow`: a part of it is still at the computer until then.
 */
export type Break = 'refused' | 'no way there' | 'no such name' | 'wrong key' | 'before' | 'after' | 'half' | 'garbled' | 'lost' | 'slow';

/** The network between one computer, which has this key and this address, and the store. Every message is text on its way. */
export function networkTo(store: StoreEnd, key: string | undefined, clock: Clock, from?: string): StoreLine & { breaks(how: Break, later?: number): void; arrive(): void; close(): void; listens(): string[] } {
  type Line = { at: ReturnType<StoreEnd['open']>; cut(): void; over: Promise<void>; open: boolean };
  let next: Break | undefined;
  /** Every message that left, once somebody listens. */
  let left: string[] | undefined;
  /** So many messages go through before that. */
  let before = 0;
  let kept: Line | undefined;
  let turn: Promise<unknown> = Promise.resolve();
  let underWay: (() => void)[] = [];

  const opened = () => {
    const over = Promise.withResolvers<void>();
    const line: Line = { at: store.open(() => line.cut(), from), over: over.promise, open: true, cut: () => {
      line.open = false;
      over.resolve();
      if (kept === line) kept = undefined;
      line.at.closed();
    } };
    line.at.shows(key);
    return line;
  };
  const exchange = async (path: string, text: string, count: number): Promise<Heard> => {
    const how = before > 0 ? undefined : next;
    if (before > 0) before -= 1;
    else next = undefined;
    if (Buffer.byteLength(text) > LONGEST_MESSAGE) return { said: 'too-long' };
    if (how === 'refused' || how === 'no way there' || how === 'no such name') return { said: 'away' };
    if (how === 'wrong key') return { said: 'stranger' };
    left?.push(`${path} ${text}`);
    const line = kept ??= opened();
    const length = Buffer.byteLength(text);
    const patience = Promise.withResolvers<'away'>();
    let stop = clock.later(how === 'slow' ? TO_A_MESSAGE : PATIENCE, () => patience.resolve('away'));
    const arrives = Promise.withResolvers<{ text: string } | 'cut'>();
    if (how === 'lost') {
      // The line is given up at this end only: what is on it still comes in, and then its end.
      underWay.push(() => arrives.resolve({ text }));
      void patience.promise.then(() => { if (kept === line) kept = undefined; });
    } else if (how === 'slow') {
      underWay.push(() => {
        stop();
        stop = clock.later(PATIENCE, () => patience.resolve('away'));
        arrives.resolve({ text });
      });
    } else arrives.resolve(how === 'before' ? 'cut' : { text });
    void line.over.then(() => arrives.resolve('cut'));
    const reply = line.at.message(path, length, () => arrives.promise);
    if (how === 'before' || how === 'lost') void reply.then(line.cut);
    const said = await Promise.race([reply, line.over, patience.promise]);
    stop();
    if (!said || said === 'away') {
      if (how !== 'lost') line.cut();
      return { said: 'away' };
    }
    const answer = JSON.stringify(said.said);
    if (said.last || how === 'after' || how === 'half') line.cut();
    if (how === 'after') return { said: 'away' };
    const came = how === 'half' ? answer.slice(0, answer.length / 2) : how === 'garbled' ? 'Not found' : answer;
    return answerFrom(came, count) ?? { said: 'away' };
  };
  const inTurn = (path: string, text: string, count: number) => {
    const mine = turn.then(() => exchange(path, text, count));
    turn = mine;
    return mine;
  };
  return {
    beat: (now, trouble, areas, life, marks, collections) => inTurn(pathOf('beat'), beatOf(now, trouble, areas, life, marks, collections), 0),
    ask: (question) => inTurn(pathOf('ask'), askOf(question), 0),
    order: (order) => inTurn(pathOf('order'), orderOf(order), 0),
    bring: (things: Thing[]) => inTurn(pathOf('bring'), deliveryOf(things), things.length),
    file: (part) => inTurn(pathOf('file'), partOf(part), 0),
    breaks: (how, later = 0) => {
      next = how;
      before = later;
    },
    /** What was still on its way comes in after all. */
    arrive: () => { for (const one of underWay.splice(0)) one(); },
    close: () => kept?.cut(),
    listens: () => left ??= [],
  };
}
