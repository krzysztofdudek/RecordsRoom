import { existsSync, readdirSync } from 'node:fs';
import { areaOf, signOf } from '../../../../both/areas/offers.ts';
import { openToWrite } from '../../../../both/database.ts';
import { nameSum, placeSum } from '../../domain/piece.ts';
import type { Reading } from '../../ports/reading.ts';
import type { Kept } from '../../ports/register.ts';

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
  const folderOf = (leave: Parameters<typeof areaOf>[0]) => `${archive}/areas/${signOf(areaOf(leave))}`;
  const inRegister = <T>(leave: Parameters<typeof areaOf>[0], nothing: T, work: (file: ReturnType<typeof openToWrite>) => T) => asked(`${folderOf(leave)}/register.sqlite`, nothing, (file) => file.prepare("select 1 from sqlite_master where name = 'reach'").get() ? work(file) : nothing);
  return {
    files: async (leave) => {
      const folder = `${folderOf(leave)}/records`;
      const isMade = inRegister(leave, false, (file) => !file.prepare('select 1 from making').get());
      const noted = inRegister(leave, [], (file) => file.prepare('select name, number from reach').all()) as { name: string; number: number }[];
      if (isMade && noted.length || !existsSync(folder) || !readdirSync(folder).some((name) => FILE.test(name))) return Object.fromEntries(noted.map(({ name, number }) => [name, number]));
      return 'unknown';
    },
    unread: async (leave) => {
      const folder = `${folderOf(leave)}/records`;
      const [noted, held] = inRegister(leave, [[], []], (file) => [
        file.prepare('select name from reach').all(),
        // From name to name, for there may be millions of pieces.
        file.prepare('with recursive names (name) as (select min(file) from kept union all select (select min(file) from kept where file > name) from names where name is not null) select name from names where name is not null').all(),
      ] as { name: string }[][]).map((all) => all.map(({ name }) => name)) as [string[], string[]];
      const there = existsSync(folder) ? readdirSync(folder).filter((name) => FILE.test(name)).map((name) => name.slice(0, -'.sqlite'.length)) : [];
      return [...new Set([...held, ...there])].filter((name) => !noted.includes(name) && !isSound(`${folder}/${name}.sqlite`)).toSorted();
    },
    count: async (leave) => inRegister(leave, 0, (file) => (file.prepare('select count(*) as n from kept').get() as { n: number }).n),
    next: async (leave, name, number) => inRegister(leave, undefined, (file) => {
      const found = file.prepare('select number, came from kept where number > ? and file = ? order by number limit 1').get(number, name) as { number: number; came: string } | undefined;
      return found && { ...found };
    }),
    cameBefore: async (leave, number) => inRegister(leave, undefined, (file) => (file.prepare('select came from kept where number < ? order by number desc limit 1').get(number) as { came: string } | undefined)?.came),
    cameFrom: async (leave, computer) => inRegister(leave, undefined, (file) => (file.prepare('select came from computers where name = ?').get(computer) as { came: string } | undefined)?.came),
    kept: async (leave, numbers) => inRegister(leave, [], (file) => {
      const of = file.prepare('select * from kept where number = ?');
      return numbers.flatMap((number) => of.get(number) as Noted | undefined ?? []).map(({ within, ...one }) => ({ ...one, ...within === null ? {} : { within } }));
    }),
    opened: async (leave, key) => inRegister(leave, undefined, (file) => {
      const last = (what: string, by: string) => (file.prepare(what).get(by) as { number: number | null } | undefined)?.number ?? undefined;
      const [thing, conversation, named] = [last('select max(number) as number from kept where key = ?', key), last('select max(number) as number from kept where within = ?', key), last('select number from things where sum = ?', nameSum(key))];
      const number = thing ?? conversation ?? named;
      return number === undefined ? undefined : { number, whole: thing === undefined && conversation !== undefined };
    }),
    pieces: async (leave, of) => [...Map.groupBy(of, ({ file }) => file)].flatMap(([name, some]) => picked(`${folderOf(leave)}/records/${name}.sqlite`, some.map(({ number }) => number))),
    isElsewhere: async (leave, computer, all) => asked(`${archive}/places.sqlite`, false, (file) => {
      const last = file.prepare('select area from stands where sum = ? and computer = ? order by number desc limit 1');
      const stands = all.flatMap((one) => (last.get(placeSum(one), computer) as { area: string } | undefined)?.area ?? []);
      return stands[0] !== undefined && stands[0] !== signOf(areaOf(leave));
    }),
  };
}
