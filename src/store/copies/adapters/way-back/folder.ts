import { closeSync, existsSync, mkdirSync, openSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { isSign } from '../../../../both/areas/offers.ts';
import { holdAlone, isSound, openToWrite } from '../../../../both/database.ts';
import { apartOf } from '../../../records/offers.ts';
import type { Kept, Night, Noted, Own } from '../../domain/night.ts';
import type { WayBack } from '../../ports/way-back.ts';
import { BYTES, CLOSED, copyFlushed, FILES, namesIn, ORDERS, orFailure, settle, summed, takenIn } from '../night-copy/bytes.ts';

const LAID = 'back';
const REPLACED = 'replaced';
const READY = 'ready';
/** What could not be read any more, once the night's took its place. */
const BROKEN = 'broken';
/** The orders of the night, so that the passphrase of then can be asked for. The night's own file may not change. */
const LENT = 'lent';
const OWN: Record<Own, string> = { state: 'state.sqlite', orders: ORDERS };
/** Without a row of these the file has lost what it held. */
const HOLDS: Record<Own, string> = { state: 'select 1 from numbers limit 1', orders: 'select 1 from keys limit 1' };
/** These stand, and what the person ordered stays with them. */
const STAY = [ORDERS, 'key.pem', 'address.txt'];
/** Made from the records again. */
const DERIVED = ['places.sqlite'];
const withJournal = (name: string) => [name, `${name}-wal`, `${name}-shm`];

function noteIn(path: string, noted: Noted) {
  const state = openToWrite(path);
  try {
    state.exec('create table if not exists nights (what text primary key, said text not null) strict');
    const put = state.prepare('insert into nights values (?, ?) on conflict (what) do update set said = excluded.said');
    for (const [name, said] of Object.entries(noted)) put.run(name, JSON.stringify(said));
  } finally {
    state.close();
  }
}

/** `archive` is the whole of it, and `place` the folder of the copies. `lent` gives a folder with the orders of this night. */
export function wayBackIn(archive: string, place: string): WayBack & { lent(night: Night): string; close(): void } {
  const [laid, replaced] = [`${archive}/${LAID}`, `${archive}/${REPLACED}`];
  let left: Kept[] = [];
  let from = '';
  let alone: { close(): void } | undefined;
  const drop = () => { for (const folder of [laid, replaced, `${archive}/${BROKEN}`, `${archive}/${LENT}`]) rmSync(folder, { recursive: true, force: true }); };
  const isRight = (path: string, { sum, size }: Kept) => existsSync(path) && statSync(path).size === size && summed(path) === sum;
  /** The files of the night with this moment, each as it was written, or nothing. */
  const wholeIn = (night: Night | undefined, files: Own[]) => {
    const one = takenIn(place).find(({ night: { at } }) => at === night?.at);
    const found = files.flatMap((file) => {
      const kept = night?.files.find(({ path }) => path === OWN[file]);
      const path = `${place}/${one?.name}/${OWN[file]}`;
      return one && kept && isRight(path, kept) ? [{ name: OWN[file], path, sum: kept.sum }] : [];
    });
    return found.length === files.length ? found : undefined;
  };
  return {
    begin: async (night) => orFailure(place, () => {
      drop();
      const one = takenIn(place).find(({ night: { at } }) => at === night.at);
      if (!one) return 'failed';
      from = `${place}/${one.name}`;
      left = night.files.filter(({ path }) => !STAY.includes(path));
      mkdirSync(`${laid}/areas`, { recursive: true, mode: 0o700 });
      return undefined;
    }),
    more: async () => orFailure(place, () => {
      let bytes = 0;
      for (const one of left.splice(0, FILES)) {
        // The rest waits for the next step.
        if (bytes >= BYTES) {
          left.push(one);
          continue;
        }
        const to = `${laid}/${one.path}`;
        mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
        const source = [`${from}/${one.path}`, ...one.once ? [`${place}/${CLOSED}/${one.sum}`] : [], `${archive}/${one.path}`].find((path) => isRight(path, one));
        if (source === undefined || copyFlushed(source, to) !== one.sum) return 'damaged';
        settle(dirname(to));
        bytes += one.size;
      }
      return left.length ? 'more' : 'done';
    }),
    ready: async (noted) => orFailure(place, () => {
      noteIn(`${laid}/state.sqlite`, noted);
      closeSync(openSync(`${laid}/${READY}`, 'w'));
      for (const folder of [`${laid}/areas`, laid, archive]) settle(folder);
      return undefined;
    }),
    drop: async () => drop(),
    broken: async () => {
      const signs = namesIn(`${archive}/areas`).filter(isSign);
      const hasRecords = signs.flatMap((sign) => [sign, apartOf(sign)]).some((area) => namesIn(`${archive}/areas/${area}/records`).some((name) => name.endsWith('.sqlite')));
      // Before the first thing came in there is nothing to lose, and a start that was cut short goes on.
      const files = (['state', 'orders'] as const).filter((file) => (file === 'state' ? hasRecords : signs.length) && !isSound(`${archive}/${OWN[file]}`, HOLDS[file]));
      if (!files.length) return undefined;
      alone ??= holdAlone(`${archive}/writer.sqlite`);
      const night = takenIn(place)[0]?.night;
      return { files, ...night && wholeIn(night, files) ? { night } : {} };
    },
    mend: async (files, night, noted) => orFailure(place, () => {
      const found = wholeIn(night, files);
      if (!found) return 'failed';
      const beside = `${archive}/${BROKEN}`;
      const clear = () => { for (const one of found.flatMap(({ name }) => withJournal(`${name}.new`))) rmSync(`${archive}/${one}`, { force: true }); };
      clear();
      try {
        for (const { name, path, sum } of found) {
          if (copyFlushed(path, `${archive}/${name}.new`) !== sum) return 'failed';
          if (name === OWN.state) noteIn(`${archive}/${name}.new`, noted);
        }
        if (!files.includes('state')) noteIn(`${archive}/${OWN.state}`, noted);
        rmSync(beside, { recursive: true, force: true });
        mkdirSync(beside, { mode: 0o700 });
        for (const { name } of found) {
          // The journal of the one before never lies beside the other one, wherever this stops.
          for (const one of withJournal(name)) if (existsSync(`${archive}/${one}`)) renameSync(`${archive}/${one}`, `${beside}/${one}`);
          settle(archive);
          renameSync(`${archive}/${name}.new`, `${archive}/${name}`);
        }
        settle(archive);
        rmSync(`${archive}/${LENT}`, { recursive: true, force: true });
        return undefined;
      } finally {
        clear();
      }
    }),
    lent: (night) => {
      const [one] = wholeIn(night, ['orders']) ?? [];
      const to = `${archive}/${LENT}/${one?.sum}`;
      // Whoever typed wrong ones waits also after another start.
      if (one && !existsSync(`${to}/${ORDERS}`)) {
        mkdirSync(to, { recursive: true, mode: 0o700 });
        copyFlushed(one.path, `${to}/${ORDERS}.new`);
        renameSync(`${to}/${ORDERS}.new`, `${to}/${ORDERS}`);
      }
      return to;
    },
    close: () => alone?.close(),
  };
}

/** Before the writer opens anything. Killed anywhere, the next start goes on from there: a name is moved away only while the one that takes its place is not there yet. */
export function goBack(archive: string) {
  const [laid, replaced] = [`${archive}/${LAID}`, `${archive}/${REPLACED}`];
  if (!existsSync(`${laid}/${READY}`)) return;
  const alone = holdAlone(`${archive}/writer.sqlite`);
  try {
    mkdirSync(replaced, { recursive: true, mode: 0o700 });
    const away = (names: string[]) => { for (const name of names) if (existsSync(`${archive}/${name}`)) renameSync(`${archive}/${name}`, `${replaced}/${name}`); };
    away(DERIVED.flatMap(withJournal));
    for (const name of ['areas', 'state.sqlite']) {
      if (!existsSync(`${laid}/${name}`)) continue;
      away(withJournal(name));
      renameSync(`${laid}/${name}`, `${archive}/${name}`);
    }
    settle(archive);
    rmSync(laid, { recursive: true });
    settle(archive);
  } finally {
    alone.close();
  }
}
