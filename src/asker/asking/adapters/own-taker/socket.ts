import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { fieldsOf, fromJson } from '../../../../both/json.ts';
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
      const { area, isNew, away } = fieldsOf(fromJson(text));
      over({ ...typeof area === 'string' ? { area } : {}, ...isNew === true ? { isNew } : {}, ...typeof away === 'string' ? { away } : {} });
    });
  }),
});
