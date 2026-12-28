import type { Kept, Register } from '../../../../src/store/records/ports/register.ts';
import { writing, type Disk } from './records.ts';

export function registerOn(disk: Disk): Register {
  const of = (area: string) => {
    const register = disk.registers.get(area);
    const nothing = { computers: new Map<string, string>(), sums: new Map<string, number>(), files: {} as Record<string, number>, pieces: new Map<number, One>(), calls: new Map<string, Set<number>>() };
    // One of an earlier release knew no keys, or no calls, and is made again.
    return register?.pieces ? { ...nothing, ...register, pieces: register.pieces, ...register.calls ? { calls: register.calls } : { files: {} } } : nothing;
  };
  type One = Omit<Kept, 'number' | 'calls'>;
  type Added = { sums: Map<string, number>; files: Record<string, number>; pieces: Map<number, One>; calls: Map<string, Set<number>>; isMore: boolean };
  const putCall = (calls: Added['calls'], sum: string, number: number) => { calls.set(sum, (calls.get(sum) ?? new Set()).add(number)); };
  let isHeld = false;
  let waiting = new Map<string, Added>();
  const nothing = (): Added => ({ sums: new Map(), files: {}, pieces: new Map(), calls: new Map(), isMore: false });
  const higher = (one: number | undefined, other: number | undefined) => one === undefined || other !== undefined && other > one ? other : one;
  const filesOf = (area: string) => {
    const files = { ...of(area).files };
    for (const [file, number] of Object.entries(waiting.get(area)?.files ?? {})) files[file] = higher(files[file], number)!;
    return files;
  };
  const write = (area: string, { sums, files, pieces, calls, isMore }: Added) => {
    writing(disk, 'register');
    const register = of(area);
    for (const [sum, number] of sums) register.sums.set(sum, higher(register.sums.get(sum), number)!);
    for (const [file, number] of Object.entries(files)) register.files[file] = higher(register.files[file], number)!;
    for (const [number, one] of pieces) {
      register.pieces.set(number, one);
      register.computers.set(one.computer, one.came);
    }
    for (const [sum, numbers] of calls) for (const number of numbers) putCall(register.calls, sum, number);
    disk.registers.set(area, { ...register, isMaking: isMore });
  };
  const lastWith = (key: string, pieces: Added['pieces'] = new Map()) => [...pieces].reduce<number | undefined>((so, [number, one]) => one.key === key ? higher(so, number) : so, undefined);
  return {
    hold: async () => { isHeld = true; },
    settle: async () => {
      isHeld = false;
      for (const [area, added] of waiting) write(area, added);
      waiting = new Map();
    },
    numberOf: async (area, sum) => higher(of(area).sums.get(sum), waiting.get(area)?.sums.get(sum)),
    keyOf: async (area, number) => (waiting.get(area)?.pieces.get(number) ?? of(area).pieces.get(number))?.key,
    lastOf: async (area, key) => higher(lastWith(key, of(area).pieces), lastWith(key, waiting.get(area)?.pieces)),
    add: async (area, things, pieces = [], isMore = false) => {
      const added = isHeld && waiting.get(area) || nothing();
      for (const { sum, number, file } of things) {
        added.sums.set(sum, higher(added.sums.get(sum), number)!);
        added.files[file] = higher(added.files[file], number)!;
      }
      for (const { number, calls = [], ...one } of pieces) {
        added.pieces.set(number, one);
        for (const sum of calls) putCall(added.calls, sum, number);
      }
      added.isMore = isMore;
      if (isHeld) waiting.set(area, added);
      else write(area, added);
    },
    withCalls: async (area, calls) => {
      const [known, added] = [of(area), waiting.get(area) ?? nothing()];
      const numbers = new Set(calls.flatMap((sum) => [...known.calls.get(sum) ?? [], ...added.calls.get(sum) ?? []]));
      const found = [...numbers].flatMap((number) => { const one = added.pieces.get(number) ?? known.pieces.get(number); return one ? [{ number, file: one.file }] : []; });
      return [...Map.groupBy(found, ({ file }) => file)].map(([file, all]) => ({ file, numbers: all.map(({ number }) => number).toSorted((a, b) => a - b) }));
    },
    highestIn: async (area, file, without) => Math.max(0, ...[...of(area).pieces].flatMap(([number, one]) => one.file === file && !without.includes(number) ? [number] : [])),
    remove: async (area, file, gone, upTo) => {
      writing(disk, 'register');
      const register = of(area);
      for (const { number, sums } of gone) {
        register.pieces.delete(number);
        for (const sum of sums) if (gone.some((one) => one.number === register.sums.get(sum))) register.sums.delete(sum);
        for (const sum of sums) register.calls.get(sum)?.delete(number);
      }
      register.files[file] = upTo;
      disk.registers.set(area, register);
    },
    files: async (area) => filesOf(area),
    isMade: async (area) => { const register = disk.registers.get(area); return !register?.isMaking && (!register || !!register.calls); },
    clear: async (area, damaged = []) => {
      const { pieces, computers, calls } = of(area);
      const kept = new Map([...pieces].filter(([, { file }]) => damaged.includes(file)));
      disk.registers.set(area, { computers, sums: new Map(), files: {}, pieces: kept, calls: new Map([...calls].map(([sum, numbers]) => [sum, new Set([...numbers].filter((number) => kept.has(number)))])), isMaking: true });
    },
  };
}
