import type { Register } from '../../../../src/store/records/ports/register.ts';
import { writing, type Disk } from './records.ts';

export function registerOn(disk: Disk): Register {
  const of = (area: string) => disk.registers.get(area) ?? { sums: new Map<string, number>(), files: {} };
  return {
    numberOf: async (area, sum) => of(area).sums.get(sum),
    add: async (area, things) => {
      writing(disk, 'register');
      const register = of(area);
      for (const { sum, number, file } of things) {
        register.sums.set(sum, Math.max(register.sums.get(sum) ?? 0, number));
        register.files[file] = Math.max(register.files[file] ?? 0, number);
      }
      disk.registers.set(area, register);
    },
    files: async (area) => ({ ...of(area).files }),
    clear: async (area) => { disk.registers.delete(area); },
  };
}
