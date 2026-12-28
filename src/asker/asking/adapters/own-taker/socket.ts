import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
import { answerFrom } from '../../../../both/line/offers.ts';
import type { Clock } from '../../../../both/time/offers.ts';
import type { OwnTaker, Whose } from '../../ports/own-taker.ts';

/** It answers out of its memory, so one that takes longer stands still. */
const PATIENCE = 2_000;

export const takerAt = (path: string, clock: Clock): OwnTaker => ({
  whoseIs: (names) => new Promise((resolve) => {
    const line = connect(path, () => line.write(`${JSON.stringify(names)}\n`));
    const stop = clock.later(PATIENCE, () => line.destroy());
    const over = (said: Whose | 'away') => {
      stop();
      resolve(said);
    };
    line.on('error', () => { /* `close` follows */ }).on('close', () => over('away'));
    createInterface({ input: line }).on('error', () => { /* the same */ }).once('line', (text) => {
      const { area, mayRead, refused, isNew, isUnread, away } = fieldsOf(fromJson(text));
      const said = fieldsOf(refused).said === 'stranger' ? { said: 'stranger' as const } : answerFrom(JSON.stringify(refused ?? null), 0);
      over({ ...typeof area === 'string' ? { area } : {}, ...typeof mayRead === 'boolean' ? { mayRead } : {}, ...said ? { refused: said } : {}, ...isNew === true ? { isNew } : {}, ...isUnread === true ? { isUnread } : {}, ...typeof away === 'string' ? { away } : {} });
    });
  }),
});
