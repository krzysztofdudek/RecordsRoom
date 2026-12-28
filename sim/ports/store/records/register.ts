import type { Kept, Register } from '../../../../src/store/records/ports/register.ts';
import { writing, type Disk } from './records.ts';

export function registerOn(disk: Disk): Register {
  const of = (area: string) => {
    const register = disk.registers.get(area);
    // One of an earlier release knew no keys, and is made again.
    return register?.pieces ? { computers: new Map<string, string>(), ...register, pieces: register.pieces } : { computers: new Map<string, string>(), sums: new Map<string, number>(), files: {} as Record<string, number>, pieces: new Map<number, Omit<Kept, 'number'>>() };
  };
  return {
    numberOf: async (area, sum) => of(area).sums.get(sum),
    keyOf: async (area, number) => of(area).pieces.get(number)?.key,
    lastOf: async (area, key) => [...of(area).pieces].filter(([, one]) => one.key === key).map(([number]) => number).toSorted((a, b) => a - b).at(-1),
    add: async (area, things, pieces = [], isMore = false) => {
      writing(disk, 'register');
      const register = of(area);
      for (const { sum, number, file } of things) {
        register.sums.set(sum, Math.max(register.sums.get(sum) ?? 0, number));
        register.files[file] = Math.max(register.files[file] ?? 0, number);
      }
      for (const { number, ...one } of pieces) {
        register.pieces.set(number, one);
        register.computers.set(one.computer, one.came);
      }
      disk.registers.set(area, { ...register, isMaking: isMore });
    },
    files: async (area) => ({ ...of(area).files }),
    isMade: async (area) => !disk.registers.get(area)?.isMaking,
    clear: async (area, damaged = []) => { const { pieces, computers } = of(area); disk.registers.set(area, { computers, sums: new Map(), files: {}, pieces: new Map([...pieces].filter(([, { file }]) => damaged.includes(file))), isMaking: true }); },
  };
}
