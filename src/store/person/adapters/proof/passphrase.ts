import { scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { openToWrite } from '../../../../both/database.ts';
import type { Chance, Clock } from '../../../../both/time/offers.ts';
import { triesOf } from '../../domain/tries.ts';
import type { Proof } from '../../ports/proof.ts';

/** One try takes 128 MB and a good part of a second, and so does each guess of whoever has the file. */
const COST = { N: 2 ** 17, r: 8, p: 1 };
const LENGTH = 32;
type Row = { cost: string; salt: Uint8Array; sum: Uint8Array; at: string; anew: number };

/** One text for the same signs, which each system may make out of other bytes. */
const sumOf = (shown: string, salt: Uint8Array, cost: typeof COST) => new Promise<Buffer>((resolve, reject) => {
  scrypt(shown.normalize('NFKC'), salt, LENGTH, { ...cost, maxmem: 256 * cost.N * cost.r }, (error, sum) => { if (error) reject(error); else resolve(sum); });
});

/** Kept as a slow checksum. The one before is overwritten. */
export function passphraseIn(folder: string, clock: Clock, chance: Chance): Proof & { close(): void } {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = openToWrite(`${folder}/orders.sqlite`);
  file.exec('create table if not exists passphrase (one integer primary key check (one = 1), cost text not null, salt blob not null, sum blob not null, at text not null, anew integer not null) strict; create table if not exists tries (computer text primary key, wrong integer not null) strict');
  const kept = () => file.prepare('select cost, salt, sum, at, anew from passphrase').get() as Row | undefined;
  const tried = triesOf(clock, {
    all: () => (file.prepare('select computer, wrong from tries').all() as { computer: string; wrong: number }[]).map(({ computer, wrong }) => [computer, wrong]),
    set: (computer, count) => file.prepare('insert into tries values (?, ?) on conflict (computer) do update set wrong = excluded.wrong').run(computer, count),
    delete: (computer) => file.prepare('delete from tries where computer = ?').run(computer),
  });
  return {
    chosen: async () => {
      const row = kept();
      return row && { at: row.at, isAnew: row.anew === 1 };
    },
    choose: async (shown) => {
      const salt = chance.bytes(16);
      const sum = await sumOf(shown, salt, COST);
      file.prepare('insert into passphrase values (1, ?, ?, ?, ?, 0) on conflict (one) do update set cost = excluded.cost, salt = excluded.salt, sum = excluded.sum, at = excluded.at, anew = 1').run(`${COST.N} ${COST.r} ${COST.p}`, salt, sum, clock.now());
    },
    of: (computer, shown) => tried(computer, async () => {
      const row = kept();
      if (!row) return false;
      const [N = 0, r = 0, p = 0] = row.cost.split(' ').map(Number);
      return timingSafeEqual(await sumOf(shown, row.salt, { N, r, p }), row.sum);
    }),
    close: () => file.close(),
  };
}
