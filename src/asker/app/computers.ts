import { join, joined, letIn } from '../asking/offers.ts';

/** What `records` does so that another computer comes to an archive, on either of the two. */
export const makeComputers = (ports: Parameters<typeof join>[0] & Parameters<typeof letIn>[0]) => ({
  joined: () => joined(ports),
  join: (on: string, at: string, key: string) => join(ports, on, at, key),
  add: (name: string, key: string, anew: boolean) => letIn(ports, name, key, anew),
});
