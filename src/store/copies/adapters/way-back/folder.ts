import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { holdAlone, openToWrite } from '../../../../both/database.ts';
import type { Kept } from '../../domain/night.ts';
import type { WayBack } from '../../ports/way-back.ts';
import { BYTES, CLOSED, copyFlushed, FILES, ORDERS, orFailure, settle, summed, takenIn } from '../night-copy/bytes.ts';

const LAID = 'back';
const REPLACED = 'replaced';
const READY = 'ready';
/** These stand, and what the person ordered stays with them. */
const STAY = [ORDERS, 'key.pem', 'address.txt'];
/** Made from the records again. */
const DERIVED = ['places.sqlite'];
const withJournal = (name: string) => [name, `${name}-wal`, `${name}-shm`];

/** `archive` is the whole of it, and `place` the folder of the copies. */
export function wayBackIn(archive: string, place: string): WayBack {
  const [laid, replaced] = [`${archive}/${LAID}`, `${archive}/${REPLACED}`];
  let left: Kept[] = [];
  let from = '';
  const drop = () => { for (const folder of [laid, replaced]) rmSync(folder, { recursive: true, force: true }); };
  const isRight = (path: string, { sum, size }: Kept) => existsSync(path) && statSync(path).size === size && summed(path) === sum;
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
      const state = openToWrite(`${laid}/state.sqlite`);
      try {
        const put = state.prepare('insert into nights values (?, ?) on conflict (what) do update set said = excluded.said');
        for (const [name, said] of Object.entries(noted)) put.run(name, JSON.stringify(said));
      } finally {
        state.close();
      }
      closeSync(openSync(`${laid}/${READY}`, 'w'));
      for (const folder of [`${laid}/areas`, laid, archive]) settle(folder);
      return undefined;
    }),
    drop: async () => drop(),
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
