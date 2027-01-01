import { existsSync, readdirSync, statSync } from 'node:fs';
import { areaOf, signOf } from '../../../../both/areas/offers.ts';
import { isDamage, openToWrite, reportDamage } from '../../../../both/database.ts';
import { besideOf, isOlder, lyingIn, searchedIn } from '../../domain/apart.ts';
import { nameSum, placeSum } from '../../domain/piece.ts';
import type { Reading } from '../../ports/reading.ts';
import type { Kept } from '../../ports/register.ts';
import { bytesAt } from '../files/bytes.ts';
import { folderIn, SMALLER } from '../files/names.ts';

const FILE = /^\d{4}-\d\d-\d\d\.\d+\.sqlite$/;
type Noted = Omit<Kept, 'within' | 'computer'> & { within: string | null };

/** `archive` is the whole of it. The writer keeps these files, and each is opened for one question, as whoever writes would, or a journal would be left behind. `picked` takes pieces out of a file of the records, and `isSound` says whether it can be read. */
export function readingIn(archive: string, picked: (path: string, numbers: number[]) => Awaited<ReturnType<Reading['pieces']>>, isSound: (path: string) => boolean): Reading {
  const asked = <T>(path: string, nothing: T, work: (file: ReturnType<typeof openToWrite>) => T) => {
    if (!existsSync(path)) return nothing;
    const file = openToWrite(path);
    try {
      return work(file);
    } finally {
      file.close();
    }
  };
  const signIn = (leave: Parameters<typeof areaOf>[0]) => signOf(areaOf(leave));
  /** That of the area, and that of what an older archive handed over for it. */
  const foldersOf = (leave: Parameters<typeof areaOf>[0]) => [signIn(leave), besideOf(signIn(leave))];
  const inRegister = <T>(area: string, nothing: T, work: (file: ReturnType<typeof openToWrite>) => T) => {
    const path = `${archive}/areas/${area}/register.sqlite`;
    try {
      return asked(path, nothing, (file) => file.prepare("select 1 from sqlite_master where name = 'reach'").get() ? work(file) : nothing);
    } catch (error) {
      if (isDamage(error)) reportDamage(path);
      throw error;
    }
  };
  /** What each of the two says. */
  const inEach = <T>(leave: Parameters<typeof areaOf>[0], nothing: T, work: (file: ReturnType<typeof openToWrite>) => T) => foldersOf(leave).map((area) => inRegister(area, nothing, work));
  const filesIn = (area: string) => {
    const folder = `${archive}/areas/${area}/records`;
    return existsSync(folder) ? readdirSync(folder).filter((name) => FILE.test(name)).map((name) => name.slice(0, -'.sqlite'.length)) : [];
  };
  const calledIn = (area: string, name: string) => searchedIn(area, name).file;
  return {
    files: async (leave) => {
      const all: Record<string, number> = {};
      for (const area of foldersOf(leave)) {
        const isMade = inRegister(area, false, (file) => !file.prepare('select 1 from making').get());
        const noted = inRegister(area, [], (file) => file.prepare('select name, number from reach').all()) as { name: string; number: number }[];
        const isUnknown = !(isMade && noted.length) && filesIn(area).length > 0;
        if (isUnknown && !isOlder(area)) return 'unknown';
        for (const { name, number } of isUnknown ? filesIn(area).map((name) => ({ name, number: Infinity })) : noted) all[calledIn(area, name)] = number;
      }
      return all;
    },
    unread: async (leave) => foldersOf(leave).flatMap((area) => {
      const [noted, held] = inRegister(area, [[], []], (file) => [
        file.prepare('select name from reach').all(),
        // From name to name, for there may be millions of pieces.
        file.prepare('with recursive names (name) as (select min(file) from kept union all select (select min(file) from kept where file > name) from names where name is not null) select name from names where name is not null').all(),
      ] as { name: string }[][]).map((all) => all.map(({ name }) => name)) as [string[], string[]];
      return [...new Set([...held, ...filesIn(area)])].filter((name) => !noted.includes(name) && !isSound(`${archive}/areas/${area}/records/${name}.sqlite`)).toSorted().map((name) => calledIn(area, name));
    }),
    next: async (leave, name, number) => {
      const { area, file: its } = lyingIn(signIn(leave), name);
      return inRegister(area, undefined, (file) => {
        const found = file.prepare('select number, came from kept where number > ? and file = ? order by number limit 1').get(number, its) as { number: number; came: string } | undefined;
        return found && { ...found };
      });
    },
    cameBefore: async (leave, number) => inEach(leave, undefined, (file) => file.prepare('select number, came from kept where number < ? order by number desc limit 1').get(number) as { number: number; came: string } | undefined).flatMap((one) => one ?? []).toSorted((a, b) => b.number - a.number)[0]?.came,
    cameFrom: async (leave, computer) => inEach(leave, undefined, (file) => (file.prepare('select came from computers where name = ?').get(computer) as { came: string } | undefined)?.came).flatMap((one) => one ?? []).toSorted().at(-1),
    kept: async (leave, numbers) => {
      const found = new Map(foldersOf(leave).flatMap((area) => inRegister(area, [], (file) => {
        const of = file.prepare('select * from kept where number = ?');
        return numbers.flatMap((number) => of.get(number) as Noted | undefined ?? []).map(({ within, ...one }) => [one.number, { ...one, file: calledIn(area, one.file), ...within === null ? {} : { within } }] as const);
      })));
      return numbers.flatMap((number) => found.get(number) ?? []);
    },
    opened: async (leave, key) => inEach(leave, undefined, (file) => {
      const last = (what: string, by: string) => (file.prepare(what).get(by) as { number: number | null } | undefined)?.number ?? undefined;
      const [thing, conversation, named] = [last('select max(number) as number from kept where key = ?', key), last('select max(number) as number from kept where within = ?', key), last('select number from things where sum = ?', nameSum(key))];
      const number = thing ?? conversation ?? named;
      return number === undefined ? undefined : { number, whole: thing === undefined && conversation !== undefined };
    }).find((one) => one !== undefined),
    pieces: async (leave, of) => [...Map.groupBy(of, ({ file }) => file)].flatMap(([name, some]) => {
      const { area, file } = lyingIn(signIn(leave), name);
      return picked(`${archive}/areas/${area}/records/${file}.sqlite`, some.map(({ number }) => number));
    }),
    bytes: async (leave, name, sum, from, most) => bytesAt(`${archive}/areas/${lyingIn(signIn(leave), name).area}/files/${sum}`, from, most),
    smaller: async (leave, name, sum) => {
      const { area } = lyingIn(signIn(leave), name);
      const folder = folderIn(archive, area);
      if (area.endsWith('/apart') || !existsSync(folder) || existsSync(`${folder}/${sum}`)) return undefined;
      const found = readdirSync(folder).find((one) => SMALLER.exec(one)?.[1] === sum);
      return found === undefined ? undefined : statSync(`${folder}/${found}`, { throwIfNoEntry: false })?.size;
    },
    isElsewhere: async (leave, computer, all) => asked(`${archive}/places.sqlite`, false, (file) => {
      const last = file.prepare('select area from stands where sum = ? and computer = ? order by number desc limit 1');
      const stands = all.flatMap((one) => (last.get(placeSum(one), computer) as { area: string } | undefined)?.area ?? []);
      return stands[0] !== undefined && stands[0] !== signIn(leave);
    }),
  };
}
