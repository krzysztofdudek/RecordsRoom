import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { answerFrom } from '../../../../both/line/offers.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import { proposedFrom, waitingFrom } from '../../domain/older-told.ts';
import type { OwnTaker } from '../../ports/own-taker.ts';

/** It answers out of its memory, so one that takes longer stands still. */
const PATIENCE = 2_000;

export function takerAt(path: string, clock: Clock): OwnTaker {
  /** One line to it, and what it says to that, or nothing when none answers. */
  const asked = (question: unknown) => new Promise<{ said: unknown } | undefined>((resolve) => {
    const line = connect(path, () => line.write(`${JSON.stringify(question)}\n`));
    const stop = clock.later(PATIENCE, () => line.destroy());
    const over = (said?: { said: unknown }) => {
      stop();
      resolve(said);
    };
    line.on('error', () => { /* `close` follows */ }).on('close', () => over());
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => over({ said: fromJson(text) }));
  });
  return {
    whoseIs: async (names) => {
      const answer = await asked(names);
      if (!answer) return 'away';
      const { area, mayRead, refused, isNew, isUnread, away } = fieldsOf(answer.said);
      const said = fieldsOf(refused).said === 'stranger' ? { said: 'stranger' as const } : answerFrom(JSON.stringify(refused ?? null), 0);
      return { ...typeof area === 'string' ? { area } : {}, ...typeof mayRead === 'boolean' ? { mayRead } : {}, ...said ? { refused: said } : {}, ...isNew === true ? { isNew } : {}, ...isUnread === true ? { isUnread } : {}, ...typeof away === 'string' ? { away } : {} };
    },
    waits: async (isWhole) => waitingFrom((await asked({ older: 'waits', isWhole }))?.said) ?? 'away',
    proposes: async (lines) => proposedFrom((await asked({ older: 'proposes', lines }))?.said) ?? 'away',
  };
}
