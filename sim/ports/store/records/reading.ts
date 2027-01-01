import { areaOf, signOf, type MayRead } from '../../../../src/both/areas/offers.ts';
import { besideOf, isOlder, lyingIn, searchedIn } from '../../../../src/store/records/domain/apart.ts';
import { nameSum, placeSum } from '../../../../src/store/records/domain/piece.ts';
import type { Reading } from '../../../../src/store/records/ports/reading.ts';
import { nameOf, type Disk } from './records.ts';

export function readingOn(disk: Disk): Reading {
  const foldersOf = (leave: MayRead) => [signOf(areaOf(leave)), besideOf(signOf(areaOf(leave)))].map((area) => ({
    mayBeUnknown: isOlder(area),
    parts: disk.areas.get(area) ?? [], register: disk.registers.get(area), called: (file: string) => searchedIn(area, file).file,
  }));
  /** In the order of their numbers. */
  const notedOf = (leave: MayRead) => foldersOf(leave).flatMap(({ register, called }) => [...register?.pieces ?? []].map(([number, one]) => ({ number, ...one, file: called(one.file) }))).toSorted((a, b) => a.number - b.number);
  return {
    files: async (leave) => {
      const all: Record<string, number> = {};
      for (const { parts, register, called, mayBeUnknown } of foldersOf(leave)) {
        const { files = {}, pieces, isMaking = false } = register ?? {};
        const isUnknown = parts.length > 0 && (isMaking || !pieces || !Object.keys(files).length);
        if (isUnknown && !mayBeUnknown) return 'unknown';
        for (const [file, number] of isUnknown ? parts.map((part) => [nameOf(part), Infinity] as const) : Object.entries(files)) all[called(file)] = number;
      }
      return all;
    },
    unread: async (leave) => foldersOf(leave).flatMap(({ parts, register, called }) => {
      const noted = Object.keys(register?.files ?? {});
      const whole = parts.filter(({ damaged }) => damaged !== 'whole' && damaged !== 'shut').map(nameOf);
      return [...new Set([...parts.map(nameOf), ...[...register?.pieces?.values() ?? []].map(({ file }) => file)])].filter((name) => !noted.includes(name) && !whole.includes(name)).toSorted().map(called);
    }),
    next: async (leave, file, after) => {
      const next = notedOf(leave).find((one) => one.file === file && one.number > after);
      return next && { number: next.number, came: next.came };
    },
    cameBefore: async (leave, number) => notedOf(leave).findLast((one) => one.number < number)?.came,
    cameFrom: async (leave, computer) => foldersOf(leave).flatMap(({ register }) => register?.computers?.get(computer) ?? []).toSorted().at(-1),
    kept: async (leave, numbers) => {
      const all = new Map(notedOf(leave).map(({ computer: _, ...one }) => [one.number, one]));
      return numbers.flatMap((number) => all.get(number) ?? []);
    },
    opened: async (leave, key) => {
      for (const { register } of foldersOf(leave)) {
        const all = [...register?.pieces ?? []].map(([number, one]) => ({ number, ...one })).toSorted((a, b) => a.number - b.number);
        const [thing, conversation, named] = [all.findLast((one) => one.key === key)?.number, all.findLast(({ within }) => within === key)?.number, register?.sums.get(nameSum(key))];
        const number = thing ?? conversation ?? named;
        if (number !== undefined) return { number, whole: thing === undefined && conversation !== undefined };
      }
      return undefined;
    },
    pieces: async (leave, of) => foldersOf(leave).flatMap(({ parts }) => parts).flatMap(({ pieces, damaged }) => pieces.filter((one) => of.some(({ number }) => number === one.number)).map((one) => damaged === 'whole' || damaged === 'shut' || damaged && one === pieces.at(-1) ? { number: one.number, damaged: true } : structuredClone(one))),
    bytes: async (leave, file, sum, from, most) => {
      const its = disk.files.get(`${lyingIn(signOf(areaOf(leave)), file).area} ${sum}`);
      return its?.whole ? Uint8Array.from(its.bytes.subarray(from, from + most)) : undefined;
    },
    smaller: async (leave, file, sum) => {
      const { area } = lyingIn(signOf(areaOf(leave)), file);
      return area.endsWith('/apart') || disk.files.get(`${area} ${sum}`)?.whole ? undefined : disk.smaller?.get(`${area} ${sum}`)?.bytes.length;
    },
    isElsewhere: async (leave, computer, all) => {
      const [last] = all.flatMap((one) => disk.places.of.get(placeSum(one))?.filter((stands) => stands.computer === computer).toSorted((a, b) => a.number - b.number).at(-1) ?? []);
      return last !== undefined && last.area !== signOf(areaOf(leave));
    },
  };
}
