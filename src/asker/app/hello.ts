import { hello } from '../asking/offers.ts';

/** What `records hello` prints for the plugin of an agent's program. */
export const makeHello = (ports: Parameters<typeof hello>[0]) => () => hello(ports);
