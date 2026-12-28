import { orderWhose, proposeWhose, whoseOlder } from '../asking/offers.ts';

type Ports = Parameters<typeof orderWhose>[0] & Parameters<typeof whoseOlder>[0] & Parameters<typeof proposeWhose>[0];
/** What `records older whose` and `records open older whose` do. */
export const makeOlder = (ports: Ports) => ({
  waits: () => whoseOlder(ports),
  proposes: (path: string) => proposeWhose(ports, path),
  opens: (isYes: boolean) => orderWhose(ports, isYes),
});
