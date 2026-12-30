import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { answerFrom, collectionsFromTaker, settledFrom, waitsFrom } from '../../../../both/line/offers.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import { proposedFrom, waitingFrom } from '../../domain/older-told.ts';
import type { OwnTaker, Whose } from '../../ports/own-taker.ts';

/** It answers out of its memory, so one that takes longer stands still. */
const PATIENCE = 2_000;
/** Every question and `records check` begin with it, and on a busy computer the answer can take many seconds. */
const FOR_AREA = 15_000;
/** It looks into each conversation that waits, and there may be thousands. */
const FOR_ALL = 2 * 60_000;

function whoseFrom(text: string): Whose {
  const { area, mayRead, refused, isNew, isUnread, away, isHelper } = fieldsOf(fromJson(text));
  const said = fieldsOf(refused).said === 'stranger' ? { said: 'stranger' as const } : answerFrom(JSON.stringify(refused ?? null), 0);
  return { ...typeof area === 'string' ? { area } : {}, ...typeof mayRead === 'boolean' ? { mayRead } : {}, ...said ? { refused: said } : {}, ...isNew === true ? { isNew } : {}, ...isUnread === true ? { isUnread } : {}, ...typeof away === 'string' ? { away } : {}, ...isHelper === true ? { isHelper } : {} };
}

export function takerAt(path: string, clock: Clock): OwnTaker {
  const asks = <T>(question: object, patience: number, from: (text: string) => T | undefined) => new Promise<T | 'away'>((resolve) => {
    const line = connect(path, () => line.write(`${JSON.stringify(question)}\n`));
    const stop = clock.later(patience, () => line.destroy());
    const over = (said: T | 'away') => {
      stop();
      resolve(said);
    };
    line.on('error', () => { /* `close` follows */ }).on('close', () => over('away'));
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => over(from(text) ?? 'away'));
  });
  return {
    collections: (asked) => asks({ collections: asked }, FOR_ALL, collectionsFromTaker),
    whoseIs: (names) => asks(names, FOR_AREA, whoseFrom),
    whatWaits: () => asks({ waits: true }, FOR_ALL, waitsFrom),
    settle: (settles) => asks({ settles }, PATIENCE, settledFrom),
    waits: (isWhole) => asks({ older: 'waits', isWhole }, PATIENCE, (text) => waitingFrom(fromJson(text))),
    proposes: (lines) => asks({ older: 'proposes', lines }, PATIENCE, (text) => proposedFrom(fromJson(text))),
  };
}
