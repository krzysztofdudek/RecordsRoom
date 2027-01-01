import { tellsOf } from '../../../both/conversations/offers.ts';
import type { Safe } from '../../../both/line/offers.ts';
import type { SourceT3, Thread } from '../../sources/offers.ts';
import type { Batch, Copy } from '../domain/copy.ts';
import { isChosen } from '../domain/fetched.ts';
import type { Waiting } from '../ports/waiting.ts';
import { partsOf } from './fetch.ts';
import { inStoreOf, keep, wantedOf, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';

/** In one step so many files are asked about, so many bytes of rows are held against T3, and so many pieces of what is gone are taken away. */
const ASKED = 500;
const ROWS = 64 * 1024 * 1024;
const SWEEPS = 32;

type Has = (file: Copy, area: string, thread: Copy, name: string | undefined) => Promise<'yes' | 'no' | 'not now'>;
/** `has`: whether the store has this file of a thread in that area, and it may go there. `name`: of a file that an agent chose. Without it the store takes nothing in this look. `threads`: those of T3, unless it could not be read. */
type Ports = { t3: SourceT3; threads: Map<string, Thread> | undefined; isOver(): boolean; has: Has | undefined };

/**
 * Lets go of what the store has in a copy that was read back. What is noted in a batch was in the store when it had begun so
 * many nights, and a whole night with a higher number has it. What was sent before the store may have lost something is never
 * let go, for nobody can tell which of it is gone there. Files are asked about anew instead.
 */
export function letsGo(waiting: Waiting, shelf: Shelf) {
  /** What the store said with the last beat. A store of an earlier release says nothing, and then nothing is let go. */
  let safe: Safe | undefined;
  /** So often the archive went back, or became another one. */
  let turns = 0;

  /** So many bytes from its beginning the store has in what it keeps. */
  const heldOf = (copy: Copy, wanted: Set<string>) => Math.min(inStoreOf(copy, wanted), copy.unheld ?? Infinity);

  /** All that may be let go once it is safe. */
  const batchNow = (): Batch => {
    const wanted = wantedOf(shelf);
    const rows = [...shelf.copies.values()].flatMap((copy): [number, number][] => copy.source === 't3' && !copy.damaged && heldOf(copy, wanted) > copy.kept ? [[copy.number, heldOf(copy, wanted)]] : []);
    const ask = [...shelf.files.values()].flatMap((copy) => copy.whole && !copy.damaged && !copy.kept && !wanted.has(copy.place) ? [copy.number] : []);
    return { rows, files: [], ask };
  };

  /** A row may have gone without its file, so the store is asked whether it has each one. */
  const storeHas = async (file: Copy, has: Has) => {
    const { thread } = partsOf(file.path);
    for (const one of shelf.copies.values()) {
      const area = one.source === 't3' && one.place === thread ? shelf.conversations.get(one.conversation)?.area : undefined;
      if (area === undefined) continue;
      const answer = await has(file, area, one, file.file && isChosen(file.file) ? file.path : undefined);
      if (answer !== 'no') return answer;
    }
    return 'no';
  };

  const collect = async (batch: Batch, { has, isOver }: Ports) => {
    if (!has) return;
    const turn = turns;
    let done = 0;
    const files = [...batch.files];
    for (const number of batch.ask.slice(0, ASKED)) {
      if (isOver()) break;
      const file = shelf.files.get(number);
      const answer = file && !file.kept && file.read ? await storeHas(file, has) : 'no';
      if (answer === 'not now') break;
      if (answer === 'yes') files.push(number);
      done += 1;
    }
    // An answer of the archive as it was says nothing of it as it is.
    if (done && turn === turns) await waiting.batched({ ...batch, files, ask: batch.ask.slice(done) });
  };

  /** How far the rows of a copy, up to this byte, are all rows that T3 still has. What was deleted there stays here. */
  const stillThere = async (t3: SourceT3, thread: Thread, copy: Copy, upTo: number) => {
    const ids = new Set<string>();
    for (let after: string | undefined, isLast = false; !isLast;) {
      const page = await t3.stamps(thread.id, after);
      if (typeof page === 'string') return undefined;
      for (const { id } of page.rows) ids.add(id);
      after = page.next;
      isLast = after === undefined;
    }
    let there = copy.kept;
    for await (const lines of linesOf(waiting, { ...copy, read: upTo, over: false }, copy.kept)) {
      if (lines === 'damaged') return there;
      for (const { text, next } of lines) {
        const id = text === undefined ? undefined : tellsOf('t3', text).id;
        // The row of the thread is called after its project too, and stands as long as the thread does.
        if (id === undefined || !ids.has(id) && !id.startsWith(`threads/${thread.id}/`)) return there;
        there = next;
      }
    }
    return there;
  };

  const drop = async (batch: Batch, { t3, threads }: Ports) => {
    const [files, rows] = [[...batch.files], [...batch.rows]];
    const wanted = wantedOf(shelf);
    const gone = async (of: Map<number, Copy>, next: Copy) => {
      if (await waiting.letGo(next) === 'full') return false;
      of.set(next.number, next);
      return true;
    };
    while (files.length) {
      const file = shelf.files.get(files[0]!);
      if (file && !file.kept && !file.damaged && !wanted.has(file.place) && !await gone(shelf.files, { ...file, kept: file.read })) return;
      files.shift();
    }
    for (let bytes = 0; rows.length && threads && bytes < ROWS;) {
      const [number, byte] = rows[0]!;
      const copy = shelf.copies.get(number);
      const thread = copy && threads.get(copy.place);
      if (copy && !copy.damaged && thread && !thread.gone) {
        const upTo = Math.min(byte, heldOf(copy, wanted));
        const there = upTo > copy.kept ? await stillThere(t3, thread, copy, upTo) : undefined;
        if (there !== undefined && there > copy.kept && !await gone(shelf.copies, { ...copy, kept: there, safe: there })) return;
        bytes += Math.max(0, upTo - copy.kept);
      }
      rows.shift();
    }
    // Without T3 nobody can tell what it still has. The next batch looks at these again.
    const left = threads ? rows : [];
    await waiting.batched(files.length || left.length ? { ...batch, files, rows: left } : undefined);
  };

  /** Notes of each thread that what it has sent never counts as safe, and drops the batch. False when the disk had no room. */
  const heedGap = async (gap: string) => {
    if (await waiting.gap() === gap) return true;
    turns += 1;
    for (const copy of [...shelf.copies.values()]) {
      if (copy.source !== 't3' || copy.next.byte <= copy.kept) continue;
      if (await keep(waiting, shelf, { ...copy, unheld: Math.min(copy.unheld ?? Infinity, copy.kept) }) === 'full') return false;
    }
    return await waiting.batched(undefined) === 'noted' && await waiting.gapped(gap) === 'noted';
  };

  return {
    /** The archive went back to a copy, or it is another one. */
    forget: () => {
      safe = undefined;
      turns += 1;
    },
    /** What came with a beat, and nothing when the beat failed or named none. */
    heard: async (said: Safe | undefined) => {
      safe = said;
      const batch = said && await waiting.batch();
      if (batch && !batch.ask.length && batch.after === undefined) await waiting.batched({ ...batch, after: said.begun });
    },
    /**
     * One bounded step, after what was brought in this look. Only here is a new name heeded: a delivery that is under way
     * would note its copy over what was noted of it.
     */
    step: async (ports: Ports) => {
      const said = safe;
      if (said?.upTo !== undefined && await heedGap(said.gap)) {
        const batch = await waiting.batch();
        if (!batch) {
          const next = batchNow();
          if ((next.rows.length || next.ask.length) && await waiting.batched(next) === 'noted') await collect(next, ports);
        } else if (batch.ask.length) await collect(batch, ports);
        else if (batch.after !== undefined && said.upTo > batch.after) await drop(batch, ports);
      }
      for (let n = 0; n < SWEEPS && await waiting.shrink() === 'more'; n++);
    },
  };
}
