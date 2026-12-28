import { areaBroughtTo, signOf, type MayBring } from '../../../both/areas/offers.ts';
import { holdsOf } from '../../../both/conversations/offers.ts';
import { isBrought, type FilePart, type Thing } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { sumsOf, textSum } from '../domain/piece.ts';
import type { Files } from '../ports/files.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { keep } from './keep.ts';

/** The area is the one the leave is for, whatever the thing says. `here` says that it is on the disk, with each file that it names. */
export async function takeIn(ports: { clock: Clock; records: Records; files: Files; register: Register; places: Places }, leave: MayBring, computer: string, thing: Thing) {
  const area = signOf(areaBroughtTo(leave));
  const { source, place, id, version, said, names, files = [], project, text } = thing;
  for (const one of files) if (isBrought(one) && !await ports.files.has(area, one.sum)) return 'no-file';
  const named = { source, place, id, version, names, ...files.length ? { files } : {}, sum: textSum(text) };
  const sums = sumsOf(named);
  const numbersOf = (all: string[]) => Promise.all(all.map((sum) => ports.register.numberOf(area, sum)));
  const [[number, ...others], moreBefore] = [await numbersOf(sums.thing), await numbersOf(sums.more)];
  // One that brings a further name or file comes in again whole, and one that lost a file since brings nothing new: for a piece without its text would be the newest of a file.
  if (number !== undefined && others.every((one) => one === number) && !moreBefore.includes(undefined)) return 'here';
  const piece = { ...named, ...project === undefined ? {} : { project }, computer, said, came: ports.clock.now(), holds: holdsOf(source, text), text };
  const put = await ports.records.add(area, piece);
  if (put === 'unreadable') return put;
  await keep(ports, area, [{ ...piece, ...put }]);
  return 'here';
}

/** Puts a part of a file to the others that came, and says how many bytes are there from its beginning. */
export const takePart = (files: Files, leave: MayBring, { sum, size, from, bytes }: FilePart) => files.put(signOf(areaBroughtTo(leave)), { sum, size, from, bytes: Buffer.from(bytes, 'base64') });
