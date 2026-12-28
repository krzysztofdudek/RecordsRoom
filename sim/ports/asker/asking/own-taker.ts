import { proposedFrom, waitingFrom } from '../../../../src/asker/asking/domain/older-told.ts';
import type { OwnTaker, Whose } from '../../../../src/asker/asking/ports/own-taker.ts';

/** What a taker that runs answers. */
export type Answers = { whoseIs(names: string[]): Promise<Whose>; older: { waits(isWhole: boolean): Promise<object>; proposes(lines: Parameters<OwnTaker['proposes']>[0]): Promise<object> } };
/** `running` gives such a taker, or nothing when none does. */
export function takerWith(running: () => Answers | undefined): OwnTaker {
  const told = async (ask: (taker: Answers) => Promise<object>) => {
    const taker = running();
    return taker && JSON.parse(JSON.stringify(await ask(taker))) as unknown;
  };
  return {
    whoseIs: async (names) => await told((one) => one.whoseIs(names)) as Whose | undefined ?? 'away',
    waits: async (isWhole) => waitingFrom(await told((one) => one.older.waits(isWhole))) ?? 'away',
    proposes: async (lines) => proposedFrom(await told((one) => one.older.proposes(lines))) ?? 'away',
  };
}
