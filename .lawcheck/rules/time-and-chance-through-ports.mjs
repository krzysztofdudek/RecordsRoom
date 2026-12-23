// A deadline of a request, AbortSignal.timeout, is no reading of the clock and stays allowed in an adapter.
import { timeIn } from './lib/time.mjs';

export async function check({ files: [file] }) {
  return (await timeIn(file)).map(({ line, what }) => ({ line, message: `${what}; ask the clock, ids or random port` }));
}
