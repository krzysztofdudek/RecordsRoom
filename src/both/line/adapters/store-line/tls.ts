import { Agent, request } from 'node:https';
import type { TLSSocket } from 'node:tls';
import type { Clock } from '../../../time/offers.ts';
import { certificateOf } from '../../domain/certificate.ts';
import { answerFrom, askOf, beatOf, deliveryOf, LONGEST_MESSAGE, orderOf, partOf, pathOf, PATIENCE, TO_A_MESSAGE } from '../../domain/messages.ts';
import type { Heard, StoreLine } from '../../ports/store-line.ts';

/** `store` is the store's certificate, taken when this computer joined. Whoever answers with another key hears nothing. */
export function tlsLine({ host, port, key, store, clock }: { host: string; port: number; key: string; store: string; clock: Clock }): StoreLine {
  // With the agent and not with each call: Node opens a new line for each function that it is given anew.
  const agent = new Agent({ keepAlive: true, maxSockets: 1, maxCachedSessions: 0, key, cert: certificateOf(key), ca: store, checkServerIdentity: () => undefined, minVersion: 'TLSv1.3' });
  const say = (path: string, text: string, count: number) => new Promise<Heard>((resolve, reject) => {
    // Not sent at all: the store would close the line in the middle, and that sounds like `away`.
    if (Buffer.byteLength(text) > LONGEST_MESSAGE) return resolve({ said: 'too-long' });
    const call = request({ agent, host, port, path, method: 'POST' }, (answer) => {
      let said = '';
      answer.setEncoding('utf8').on('data', (part) => { said += part; }).on('end', () => resolve(answerFrom(said, count) ?? { said: 'away' }));
    });
    let stop = clock.later(TO_A_MESSAGE, () => call.destroy());
    // It has left. A long one on a slow line may take longer than the patience for its answer.
    call.on('finish', () => {
      stop();
      stop = clock.later(PATIENCE, () => call.destroy());
    });
    call.on('error', (error: NodeJS.ErrnoException) => {
      if ((call.socket as TLSSocket | null)?.authorizationError) resolve({ said: 'stranger' });
      else if (!error.code) reject(error);
    });
    call.on('close', () => {
      stop();
      resolve({ said: 'away' });
    });
    call.end(text);
  });
  return {
    beat: (now, trouble, areas, life, marks, collections) => say(pathOf('beat'), beatOf(now, trouble, areas, life, marks, collections), 0),
    bring: (things) => say(pathOf('bring'), deliveryOf(things), things.length),
    file: (part) => say(pathOf('file'), partOf(part), 0),
    ask: (question) => say(pathOf('ask'), askOf(question), 0),
    order: (order) => say(pathOf('order'), orderOf(order), 0),
  };
}
