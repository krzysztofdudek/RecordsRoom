import type { Cards } from '../../both/areas/offers.ts';
import type { Log } from '../../both/faults/offers.ts';
import { fieldsOf, fromJson } from '../../both/json.ts';
import { ENDED, linesOf, written } from '../../both/line/offers.ts';

type Answer = (line: unknown) => Promise<unknown>;

/** One line in, one line out, or `ENDED` after a fault, and then the program ends. */
export const answering = (log: Log, answer: Answer) => async (text: string) => {
  try {
    const { n, ask } = fieldsOf(fromJson(text));
    return written({ n, answer: await answer(ask) ?? null });
  } catch {
    // Any fault. Node would print its words, and other accounts may read the log.
    log.say('a call failed');
    return ENDED;
  }
};

/** The log of a helper: its line goes to the store over the pipe, and the store writes it. */
export const lineLog = (put: (text: string) => void): Log => ({ say: (line) => put(written({ log: line })) });

/** A program's start, such as the opening of its files, behind the same guard. */
export async function starting(log: Log, start: () => Promise<Answer>) {
  try {
    return answering(log, await start());
  } catch {
    // Any fault, as above.
    log.say('a call failed');
    return ENDED;
  }
}

export const tellStore = (told: Cards) => { process.stdout.write(written({ told })); };

/** How the store's own programs are spoken to. The store starts again one that a fault ended. */
export async function linesDoor(start: () => Promise<Answer>) {
  const log = lineLog((text) => { process.stdout.write(text); });
  // Every way out ends the process at once: a socket or a timer that is still open would keep it, and so would a broken pipe
  // to the store, over whose error it would log for ever.
  const fail = () => {
    log.say('a call failed');
    process.exit(1);
  };
  // What breaks outside an answer and a start.
  process.on('uncaughtException', fail);
  const answered = await starting(log, start);
  if (answered === ENDED) process.exit(1);
  const read = linesOf();
  for await (const bytes of process.stdin) {
    const lines = read(bytes);
    if (!lines) return fail();
    for (const text of lines) {
      const said = await answered(text);
      if (said === ENDED) process.exit(1);
      process.stdout.write(said);
    }
  }
  process.exit();
}
