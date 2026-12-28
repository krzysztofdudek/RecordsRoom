import type { Clock } from '../../../../src/both/time/offers.ts';
import { triesOf } from '../../../../src/store/person/domain/tries.ts';
import type { Proof } from '../../../../src/store/person/ports/proof.ts';

export type Chosen = { shown: string; at: string; isAnew: boolean };
export function proofOn(disk: { passphrase?: Chosen }, clock: Clock): Proof {
  const tried = triesOf(clock);
  return {
    chosen: async () => disk.passphrase && { at: disk.passphrase.at, isAnew: disk.passphrase.isAnew },
    choose: async (shown) => { disk.passphrase = { shown, at: clock.now(), isAnew: disk.passphrase !== undefined }; },
    of: (computer, shown) => tried(computer, async () => disk.passphrase?.shown.normalize('NFKC') === shown.normalize('NFKC')),
  };
}
