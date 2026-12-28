import { check } from '../asking/offers.ts';

/** What `records check` says of this computer. */
export const makeCheck = (ports: Parameters<typeof check>[0]) => () => check(ports);
