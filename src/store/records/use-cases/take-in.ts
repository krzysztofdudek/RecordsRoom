import { areaBroughtTo, signOf, type MayBring } from '../../../both/areas/offers.ts';
import { holdsOf } from '../../../both/conversations/offers.ts';
import { isBrought, type FilePart, type Thing } from '../../../both/line/offers.ts';
import type { Chance, Clock } from '../../../both/time/offers.ts';
import type { Seal } from '../domain/key.ts';
import { isFile, sumsOf, textSum, thingSum, wordsSum, type Piece } from '../domain/piece.ts';
import type { Files } from '../ports/files.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { firstKeys, keep } from './keep.ts';

/**
 * A key never opens another thing. A file keeps its own when its text changes, and takes it along to a new name. So what comes
 * under the old name after that is another file, and gets one of its own.
 */
async function keysFor(register: Register, seal: Seal, area: string, piece: Pick<Piece, 'source' | 'place' | 'id' | 'sum' | 'text'>) {
  const first = firstKeys(seal, piece);
  if (!isFile(piece.source)) return first;
  /** The key of the last thing with this sum, while nothing newer has that key. */
  const openedBy = async (sum: string) => {
    const number = await register.numberOf(area, sum);
    const key = number === undefined ? undefined : await register.keyOf(area, number);
    return { isKnown: number !== undefined, key: key !== undefined && await register.lastOf(area, key) === number ? key : undefined };
  };
  const here = await openedBy(thingSum(piece));
  if (here.isKnown) return here.key === undefined ? first : { key: here.key };
  const moved = piece.text.trim() ? (await openedBy(wordsSum(piece))).key : undefined;
  return moved === undefined ? first : { key: moved };
}

/** The area is the one the leave is for, whatever the thing says. `here` says that it is on the disk, with each file that it names. */
export async function takeIn(ports: { clock: Clock; chance: Chance; here: string; records: Records; files: Files; register: Register; places: Places }, leave: MayBring, computer: string, thing: Thing) {
  const area = signOf(areaBroughtTo(leave));
  const { source, place, id, version, said, names, files = [], project, text } = thing;
  for (const one of files) if (isBrought(one) && !await ports.files.has(area, one.sum)) return 'no-file';
  const named = { source, place, id, version, names, ...files.length ? { files } : {}, sum: textSum(text) };
  const sums = sumsOf(named);
  const numbersOf = (all: string[]) => Promise.all(all.map((sum) => ports.register.numberOf(area, sum)));
  const [[number, ...others], moreBefore] = [await numbersOf(sums.thing), await numbersOf(sums.more)];
  // One that brings a further name or file comes in again whole, and one that lost a file since brings nothing new: for a piece without its text would be the newest of a file.
  if (number !== undefined && others.every((one) => one === number) && !moreBefore.includes(undefined)) return 'here';
  const seal = await ports.records.seal(ports.chance, ports.here);
  const piece = { ...named, ...await keysFor(ports.register, seal, area, { ...named, text }), ...project === undefined ? {} : { project }, computer, said, came: ports.clock.now(), holds: holdsOf(source, text), text };
  const put = await ports.records.add(area, piece);
  if (put === 'unreadable') return put;
  await keep(ports, seal, area, [{ ...piece, ...put }]);
  return 'here';
}

/** Puts a part of a file to the others that came, and says how many bytes are there from its beginning. */
export const takePart = (files: Files, leave: MayBring, { sum, size, from, bytes }: FilePart) => files.put(signOf(areaBroughtTo(leave)), { sum, size, from, bytes: Buffer.from(bytes, 'base64') });
