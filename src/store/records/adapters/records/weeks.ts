import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isSign } from '../../../../both/areas/offers.ts';
import { holdAlone, isShut, openToWrite } from '../../../../both/database.ts';
import { fault } from '../../../../both/faults/offers.ts';
import { apartOf, isOlder, olderOf } from '../../domain/apart.ts';
import { monthOf, type Count } from '../../domain/count.ts';
import { signFor, type Seal } from '../../domain/key.ts';
import { numbersAfter } from '../../domain/numbers.ts';
import { lastParts } from '../../domain/parts.ts';
import { FULL, isClosed, weekOf } from '../../domain/week.ts';
import type { Read } from '../../domain/piece.ts';
import type { Records } from '../../ports/records.ts';
import { aboutOf, countedFrom, highestIn, isDamaged, isWhole, make, namedIn, notedFrom, opened, pieceFrom, reading, sealOf, settle, type File, type Row } from './file.ts';
import { linesAt, pack } from './pack.ts';
import { stretchIn } from './stretch.ts';

const NAME = /^((\d{4}-\d\d-\d\d)\.(\d+))\.sqlite$/;
const MARK = 'mark-';
/** So many files stay open. One conversation goes on in one week, and only an old archive comes in for many at once. To close one and open it again costs more waits for the disk than what is written into it. */
const OPEN = 32;
type Held = { file: File; path: string; name: string; week: string; bytes: number; lastCame?: string };
/** The files over which the writer's own work goes on, and why. */
type Passed = 'damaged' | 'shut';

const namesIn = (folder: string) => existsSync(folder) ? readdirSync(folder) : [];

function factsOf(file: File) {
  const packed = !!file.prepare('select 1 from blocks limit 1').get();
  // Adding up every row takes long over a large archive, and of a packed file nobody asks.
  const { bytes } = packed ? { bytes: 0 } : file.prepare('select coalesce(sum(size), 0) as bytes from pieces').get() as { bytes: number };
  const last = file.prepare('select came from pieces order by number desc limit 1').get() as { came: string } | undefined;
  return { highest: highestIn(file), packed, bytes, lastCame: last?.came };
}

/** `archive` is the whole of it. */
export function recordsIn(archive: string, full: number = FULL): Records & { close(): void } {
  const folder = resolve(archive);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const alone = holdAlone(`${folder}/writer.sqlite`);

  /** Found since this start. */
  const passed = new Map<string, Passed>();
  /** The writer's own work goes on without a file that is damaged or may not be opened. */
  const orPassed = <T extends object | number | boolean>(path: string, work: () => T): T | Passed => {
    const why = passed.get(path);
    if (why) return why;
    try {
      return work();
    } catch (error) {
      const found = isDamaged(error) ? 'damaged' : isShut(path, error) ? 'shut' : undefined;
      if (!found) throw error;
      passed.set(path, found);
      return found;
    }
  };

  const areasIn = () => {
    const signs = namesIn(`${folder}/areas`).filter(isSign);
    const withApart = (areas: string[]) => areas.flatMap((area) => [area, apartOf(area)]).filter((area) => existsSync(`${folder}/areas/${area}`));
    return [...withApart(signs), ...withApart(signs.map(olderOf))];
  };
  const folderOf = (area: string) => `${folder}/areas/${area}/records`;
  const filesOf = (area: string) => namesIn(folderOf(area)).flatMap((file) => {
    const [, name, week, part] = NAME.exec(file) ?? [];
    return name && week ? [{ path: `${folderOf(area)}/${file}`, name, week, part: Number(part) }] : [];
  }).toSorted((a, b) => a.part - b.part);

  const pathOf = (area: string, name: string) => filesOf(area).find((one) => one.name === name)?.path;

  const state = openToWrite(`${folder}/state.sqlite`);
  state.exec('create table if not exists numbers (upto integer primary key) strict; create table if not exists seal (sign text not null, secret text not null) strict; create table if not exists taken (number integer primary key, area text not null, file text not null, computer text not null, month text not null) strict');
  let noted = (state.prepare('select coalesce(max(upto), 0) as n from numbers').get() as { n: number }).n;
  // An archive with areas and no noted row has lost its state, and would give numbers again.
  if (!noted && areasIn().some((area) => filesOf(area).length)) throw fault('records without their state');
  const last = lastParts();
  for (const area of areasIn()) {
    // What a killed writer left half made.
    for (const name of namesIn(folderOf(area))) if (name.includes('.new') || name.includes('.packed')) rmSync(`${folderOf(area)}/${name}`, { force: true });
    // A state that came from a copy may be behind the records.
    for (const { path, name } of filesOf(area)) {
      const highest = orPassed(path, () => reading(path, highestIn));
      const number = typeof highest === 'string' ? 0 : highest;
      noted = Math.max(noted, number);
      last.saw(area, name, number);
    }
  }
  let latest = noted;
  const next = numbersAfter(noted, (upTo) => { state.prepare('insert into numbers values (?)').run(upTo); });

  /** The files that took in something since this start, by area and week. The one that was used longest ago stands first. */
  const open = new Map<string, Held>();
  /** The files of older archives that are not packed, by their paths, and what is known of each. They are looked for once, when somebody asks first. After that a week that goes on is not read again, for so many weeks go on in turn that this would be most of the work. */
  let loose: Map<string, { area: string; week: string } & ReturnType<typeof factsOf>> | undefined;
  const looseIn = () => loose ??= new Map(areasIn().filter(isOlder).flatMap((area) => filesOf(area).flatMap(({ path, week }) => {
    const facts = orPassed(path, () => reading(path, factsOf));
    return typeof facts === 'string' || facts.packed ? [] : [[path, { area, week, ...facts }] as const];
  })));
  const packed = (path: string) => {
    const said = orPassed(path, () => pack(path));
    // One that cannot be read frees nothing.
    if (said !== false) loose?.delete(path);
    return said === true;
  };
  /** By their areas. Each is the name of an empty folder, which is there or is not and never half of it. One that is taken away while this writer has files open beside it is gone for the next one. */
  const marks = new Map(areasIn().filter(isSign).flatMap((area) => namesIn(`${folder}/areas/${olderOf(area)}`).filter((name) => name.startsWith(MARK)).map((name) => [area, name.slice(MARK.length)] as const)));
  let isHeld = false;
  /** The files that this round of tidying has not looked at. */
  let round: { area: string; path: string; week: string }[] | undefined;
  /** The one file in which pieces wait. Were there two, a stop could leave a later piece and take the one before it. */
  let waiting: File | undefined;
  const settleWaiting = () => {
    waiting?.exec('commit');
    waiting = undefined;
  };
  const shut = (key: string) => {
    if (open.get(key)?.file === waiting) settleWaiting();
    open.get(key)?.file.close();
    open.delete(key);
  };

  /** The file of the week that takes this piece: the last part while it is open and holds what it held, else the next. */
  const fileFor = (area: string, week: string, came: string) => {
    const key = `${area} ${week}`;
    const held = open.get(key);
    if (held && !passed.has(held.path) && !isClosed(held, came, full)) {
      open.delete(key);
      open.set(key, held);
      return held;
    }
    shut(key);
    const there = filesOf(area).findLast((one) => one.week === week);
    const seen = last.of(area, week);
    const facts = there && there.part >= seen.part && orPassed(there.path, () => loose?.get(there.path) ?? reading(there.path, factsOf));
    const goesOn = typeof facts === 'object' && facts.highest >= seen.number && !facts.packed && !isClosed({ week, ...facts }, came, full);
    const part = Math.max(there?.part ?? 0, seen.part) + (goesOn ? 0 : 1);
    const name = `${week}.${part}`;
    const path = `${folderOf(area)}/${name}.sqlite`;
    if (!goesOn) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      make(path);
    }
    // Also for a file that is there: whoever made it may have been killed before its name was on the disk.
    if (!goesOn || !loose?.has(path)) for (let at = dirname(path); at.length >= folder.length; at = dirname(at)) settle(at);
    last.saw(area, name, goesOn ? facts.highest : 0);
    const fresh: Held = { file: opened(path), path, name, week, bytes: goesOn ? facts.bytes : 0, lastCame: goesOn ? facts.lastCame : undefined };
    open.set(key, fresh);
    if (open.size > OPEN) shut(open.keys().next().value!);
    return fresh;
  };

  return {
    hold: async () => { isHeld = true; },
    settle: async () => {
      isHeld = false;
      settleWaiting();
    },
    seal: async (chance, computer) => {
      const sealed = () => state.prepare('select sign, secret from seal').get() as Seal | undefined;
      if (!sealed()) state.prepare('insert into seal values (?, ?)').run(signFor(computer), Buffer.from(chance.bytes(32)).toString('hex'));
      return { ...sealed()! };
    },
    mark: async (area, chance) => {
      const known = marks.get(area);
      if (known !== undefined) return known;
      const mark = Buffer.from(chance.bytes(8)).toString('hex');
      const own = `${folder}/areas/${olderOf(area)}`;
      mkdirSync(`${own}/${MARK}${mark}`, { recursive: true, mode: 0o700 });
      for (let at = own; at.length >= folder.length; at = dirname(at)) settle(at);
      marks.set(area, mark);
      return mark;
    },
    marks: async () => [...marks.values()],
    last: async () => latest,
    add: async (area, piece) => {
      if (!piece.text.isWellFormed()) return 'unreadable';
      // Before a file is made: files without a noted number are an archive that lost its state.
      const number = latest = next();
      const about = aboutOf(piece);
      const line = Buffer.from(piece.text);
      const week = weekOf(piece.said, piece.came);
      const into = (held: Held) => {
        if (isHeld && !waiting) {
          held.file.exec('begin');
          waiting = held.file;
        }
        held.file.prepare('insert into pieces values (?, ?, ?, ?, ?, ?, null, null)').run(number, sealOf(number, about, line), about, piece.came, line.length, line);
        held.bytes += line.length;
        held.lastCame = piece.came;
        if (isOlder(area)) loose?.set(held.path, { area, week, packed: false, highest: number, bytes: held.bytes, lastCame: held.lastCame });
        last.saw(area, held.name, number);
        return { number, file: held.name };
      };
      const file = () => fileFor(area, week, piece.came);
      const held = file();
      if (waiting !== held.file) settleWaiting();
      // Pieces that wait in a damaged file are lost, so that is no matter of this piece alone.
      const put = waiting ? into(held) : orPassed(held.path, () => into(held));
      // Once: when the next file is damaged too, it is not the file.
      return typeof put === 'string' ? into(file()) : put;
    },
    after: async (area, name, number, most, room = Infinity) => {
      const path = pathOf(area, name);
      return path === undefined ? 'gone' : orPassed(path, () => reading(path, (file) => stretchIn(file, number, most, room)));
    },
    numberAfter: async (area, name, number) => {
      const path = pathOf(area, name);
      const next = path === undefined ? 0 : orPassed(path, () => reading(path, (file) => (file.prepare('select coalesce(min(number), 0) as n from pieces where number > ?').get(number) as { n: number }).n));
      return typeof next === 'number' && next ? next : undefined;
    },
    notedAfter: async (area, number, most) => {
      for (let from = number; ;) {
        // The numbers first, for each file could hold `most` of them, and with all they say of a piece that would fill the memory.
        let numbers: number[] = [];
        for (const { path } of filesOf(area)) {
          const below = numbers.length === most ? numbers.at(-1)! : Number.MAX_SAFE_INTEGER;
          const more = orPassed(path, () => reading(path, (file) => file.prepare('select number from pieces where number > ? and number < ? order by number limit ?').all(from, below, most).map((row) => row.number as number)));
          if (typeof more !== 'string') numbers = numbers.concat(more).sort((a, b) => a - b).slice(0, most);
        }
        const upTo = numbers.at(-1);
        if (upTo === undefined) return [];
        const found = filesOf(area).flatMap(({ path, name }) => {
          const rows = orPassed(path, () => reading(path, (file) => file.prepare('select number, about from pieces where number > ? and number <= ? order by number').all(from, upTo) as Pick<Row, 'number' | 'about'>[]));
          return typeof rows === 'string' ? [] : rows.flatMap((row) => notedFrom(row, name));
        });
        if (found.length) return found.sort((a, b) => a.number - b.number);
        // None of these can be read, and nothing here would say that no more come.
        from = upTo;
      }
    },
    files: async (area) => Object.fromEntries(filesOf(area).flatMap(({ path, name }) => {
      const highest = orPassed(path, () => reading(path, highestIn));
      return highest === 'damaged' ? [] : [[name, highest === 'shut' ? Infinity : highest]];
    })),
    all: async (area) => {
      const found = filesOf(area).map(({ path, name }) => [name, orPassed(path, () => reading(path, highestIn))] as const);
      return found.every((one): one is [string, number] => typeof one[1] === 'number') ? Object.fromEntries(found) : undefined;
    },
    again: async (area) => {
      for (const { path } of filesOf(area)) {
        if (passed.get(path) !== 'shut') continue;
        passed.delete(path);
        orPassed(path, () => reading(path, highestIn));
      }
    },
    namedBy: async (area, name, numbers) => {
      settleWaiting();
      const path = pathOf(area, name);
      const found = path === undefined ? false : orPassed(path, () => reading(path, (file) => {
        const one = file.prepare('select about from pieces where number = ?');
        const named = numbers.map((number) => namedIn(one.get(number)?.about));
        return named.every((sums) => sums !== undefined) && { sums: named.flat() };
      }));
      return typeof found === 'object' ? found.sums : undefined;
    },
    expect: async (area, files) => { for (const [name, number] of Object.entries(files)) last.saw(area, name, number); },
    areas: async () => areasIn(),
    these: async (area, name, numbers) => {
      settleWaiting();
      const path = pathOf(area, name);
      const found = path === undefined ? [] : orPassed(path, () => reading(path, (file) => [...linesAt(file, numbers)].flatMap(([row, line]) => isWhole(row, line) ? [pieceFrom(row, line)] : [])));
      return typeof found === 'string' ? [] : found;
    },
    remove: async (area, name, numbers) => {
      settleWaiting();
      const path = pathOf(area, name);
      for (const [key, held] of open) if (held.path === path) shut(key);
      if (path === undefined) return true;
      const gone = orPassed(path, () => reading(path, (file) => {
        const about = file.prepare('select number, about from pieces where number = ?');
        return numbers.flatMap((number) => about.all(number) as Pick<Row, 'number' | 'about'>[]).map((row) => ({ number: row.number, one: countedFrom(row) }));
      }));
      if (typeof gone === 'string' || orPassed(path, () => pack(path, new Set(numbers))) !== true) return false;
      loose?.delete(path);
      const note = state.prepare('insert into taken values (?, ?, ?, ?, ?) on conflict (number) do nothing');
      for (const { number, one } of gone) note.run(number, area, name, one.computer, monthOf(one));
      return true;
    },
    taken: async (area, name) => (state.prepare('select computer, month, count(*) as things from taken where area = ? and file = ? group by computer, month').all(area, name) as Omit<Required<Count>, 'area'>[]).map((one) => ({ area, ...one })),
    tidy: async (now) => {
      round ??= areasIn().flatMap((area) => filesOf(area).map(({ path, week }) => ({ area, path, week })));
      const next = round.shift();
      if (!next) {
        round = undefined;
        return false;
      }
      const { area, path, week } = next;
      // It may have been taken away since the round began.
      if (!existsSync(path)) return 'more';
      const key = `${area} ${week}`;
      const mine = open.get(key)?.path === path;
      const facts = mine ? { packed: false, ...open.get(key)! } : orPassed(path, () => reading(path, factsOf));
      if (typeof facts === 'string' || facts.packed || !isClosed({ ...facts, week }, now, full)) return 'more';
      if (mine) shut(key);
      return packed(path) || 'more';
    },
    press: async (room) => {
      settleWaiting();
      const all = [...looseIn()].toSorted(([, a], [, b]) => b.bytes - a.bytes);
      if (all.reduce((so, [, { bytes }]) => so + bytes, 0) <= room) return false;
      for (const [path, { area, week }] of all) {
        if (open.get(`${area} ${week}`)?.path === path) shut(`${area} ${week}`);
        if (packed(path)) return true;
      }
      return false;
    },
    close: () => {
      // What was not settled is lost, as in a stop.
      waiting = undefined;
      for (const key of [...open.keys()]) shut(key);
      state.close();
      alone.close();
    },
  };
}
