import type { Reported } from '../../../../src/both/line/offers.ts';
import type { Computers } from '../../../../src/store/state/ports/computers.ts';

export const computersOn = (disk: { computers: Record<string, Reported> }): Computers => ({
  all: async () => structuredClone(disk.computers),
  note: async (computer, said) => { disk.computers[computer] = structuredClone(said); },
});
