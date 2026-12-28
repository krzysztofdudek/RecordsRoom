import { areaOf, signOf, type MayRead } from '../../../../src/both/areas/offers.ts';
import { nameSum, placeSum } from '../../../../src/store/records/domain/piece.ts';
import type { Reading } from '../../../../src/store/records/ports/reading.ts';
import { nameOf, type Disk } from './records.ts';

export function readingOn(disk: Disk): Reading {
  const partsOf = (leave: MayRead) => disk.areas.get(signOf(areaOf(leave))) ?? [];
  const registerOf = (leave: MayRead) => disk.registers.get(signOf(areaOf(leave)));
  /** In the order of their numbers. */
  const notedOf = (leave: MayRead) => [...registerOf(leave)?.pieces ?? []].map(([number, one]) => ({ number, ...one })).toSorted((a, b) => a.number - b.number);
  return {
    files: async (leave) => {
      const { files = {}, pieces, isMaking = false } = registerOf(leave) ?? {};
      return partsOf(leave).length && (isMaking || !pieces || !Object.keys(files).length) ? 'unknown' : { ...files };
    },
    unread: async (leave) => {
      const noted = Object.keys(registerOf(leave)?.files ?? {});
      const whole = partsOf(leave).filter(({ damaged }) => damaged !== 'whole' && damaged !== 'shut').map(nameOf);
      return [...new Set([...partsOf(leave).map(nameOf), ...notedOf(leave).map(({ file }) => file)])].filter((name) => !noted.includes(name) && !whole.includes(name)).toSorted();
    },
    count: async (leave) => registerOf(leave)?.pieces?.size ?? 0,
    next: async (leave, file, after) => {
      const next = notedOf(leave).find((one) => one.file === file && one.number > after);
      return next && { number: next.number, came: next.came };
    },
    cameBefore: async (leave, number) => notedOf(leave).findLast((one) => one.number < number)?.came,
    cameFrom: async (leave, computer) => registerOf(leave)?.computers?.get(computer),
    kept: async (leave, numbers) => numbers.flatMap((number) => {
      const { computer: _, ...one } = registerOf(leave)?.pieces?.get(number) ?? {};
      return 'key' in one ? [{ number, ...one }] : [];
    }),
    opened: async (leave, key) => {
      const all = notedOf(leave);
      const [thing, conversation, named] = [all.findLast((one) => one.key === key)?.number, all.findLast(({ within }) => within === key)?.number, registerOf(leave)?.sums.get(nameSum(key))];
      const number = thing ?? conversation ?? named;
      return number === undefined ? undefined : { number, whole: thing === undefined && conversation !== undefined };
    },
    pieces: async (leave, of) => partsOf(leave).flatMap(({ pieces, damaged }) => pieces.filter((one) => of.some(({ number }) => number === one.number)).map((one) => damaged === 'whole' || damaged === 'shut' || damaged && one === pieces.at(-1) ? { number: one.number, damaged: true } : structuredClone(one))),
    isElsewhere: async (leave, computer, all) => {
      const [last] = all.flatMap((one) => disk.places.of.get(placeSum(one))?.filter((stands) => stands.computer === computer).toSorted((a, b) => a.number - b.number).at(-1) ?? []);
      return last !== undefined && last.area !== signOf(areaOf(leave));
    },
  };
}
