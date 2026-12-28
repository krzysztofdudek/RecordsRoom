import type { Reported } from '../../../../src/both/line/offers.ts';
import type { Computers } from '../../../../src/store/state/ports/computers.ts';

export const computersOn = (disk: { computers: Record<string, Reported> }): Computers => ({
  // What a computer said is laid down whole, and never changed.
  all: async () => ({ ...disk.computers }),
  note: async (computer, said) => { disk.computers[computer] = structuredClone(said); },
});
