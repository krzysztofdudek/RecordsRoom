import type { MayRead } from '../../../both/areas/offers.ts';
import type { Reach, Reason } from '../../../both/answers/offers.ts';
import { isBeside, type Reading } from '../../records/offers.ts';
import type { State } from '../../search/offers.ts';
import { howFar, type Standing } from '../domain/how-far.ts';

const NOTHING: State = { isWhole: false, files: {}, passed: [], things: 0, leftOut: 0, lacks: {} };

/** Holds the index, as it was when somebody looked into it, against the register of now. What came in between counts as missing. */
export async function lookHowFar(reading: Reading, leave: MayRead, area: string, now: string, standing: Standing, state = NOTHING): Promise<Reach | Reason> {
  const files = await reading.files(leave);
  if (files === 'unknown') return { reason: 'failed' };
  // An index that knows more than the register was asked while that one was gone.
  if (Object.entries(state.files).some(([name, upTo]) => upTo > (files[name] ?? 0))) return { reason: 'failed' };
  const unread = await reading.unread(leave);
  const open = Object.entries(files).filter(([name, number]) => !state.passed.includes(name) && !unread.includes(name) && number > (state.files[name] ?? 0)).map(([name]) => name);
  /** The first thing in these files that the index has not, and when the last one before it came. */
  const behindIn = async (names: string[]) => {
    const next = (await Promise.all(names.map((name) => reading.next(leave, name, state.files[name] ?? 0)))).flatMap((one) => one ?? []).toSorted((a, b) => a.number - b.number)[0];
    const before = next && await reading.cameBefore(leave, next.number);
    return next && { came: next.came, ...before === undefined ? {} : { before } };
  };
  const [behind, handed] = [open.filter((name) => !isBeside(name)), open.filter(isBeside)];
  const [own, older] = [await behindIn(behind), await behindIn(handed)];
  const came = await Promise.all(standing.bringers.map(async ({ computer }) => [computer, await reading.cameFrom(leave, computer)] as const));
  return howFar(area, {
    now, standing, state, open, unread, highest: Math.max(0, ...Object.values(files).filter(Number.isFinite)),
    came: Object.fromEntries(came.flatMap(([computer, at]) => at === undefined ? [] : [[computer, at]])),
    ...own ? { behind: own } : {}, ...handed.length ? { older: older ?? 'unknown' } : {},
  });
}
