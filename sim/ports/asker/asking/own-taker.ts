import { proposedFrom, waitingFrom } from '../../../../src/asker/asking/domain/older-told.ts';
import type { OwnTaker, Whose } from '../../../../src/asker/asking/ports/own-taker.ts';
import type { Settled, Settles, WhatWaits } from '../../../../src/both/line/offers.ts';

/** What a taker that runs answers. */
export type Answers = { whoseIs(names: string[]): Promise<Whose>; whatWaits(): Promise<WhatWaits>; settle(settles: Settles): Promise<Settled>; collections(asked: Parameters<OwnTaker['collections']>[0]): Promise<{ came: 'done' | 'not-done'; lines: string[] }>; older: { waits(isWhole: boolean): Promise<object>; proposes(lines: Parameters<OwnTaker['proposes']>[0]): Promise<object> } };
/** `running` gives such a taker, or nothing when none does. */
export function takerWith(running: () => Answers | undefined): OwnTaker {
  const told = async <T>(ask: (taker: Answers) => Promise<T>) => {
    const taker = running();
    return taker && JSON.parse(JSON.stringify(await ask(taker))) as T;
  };
  return {
    collections: async (asked) => await told((one) => one.collections(asked)) ?? 'away',
    whoseIs: async (names) => await told((one) => one.whoseIs(names)) ?? 'away',
    whatWaits: async () => await told((one) => one.whatWaits()) ?? 'away',
    settle: async (settles) => await told((one) => one.settle(settles)) ?? 'away',
    waits: async (isWhole) => waitingFrom(await told((one) => one.older.waits(isWhole))) ?? 'away',
    proposes: async (lines) => proposedFrom(await told((one) => one.older.proposes(lines))) ?? 'away',
  };
}
