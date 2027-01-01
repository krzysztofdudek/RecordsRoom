import { areaBroughtTo, signOf, type MayBring } from '../../../both/areas/offers.ts';
import { holdsOf, LOOKED_AT, standOf } from '../../../both/conversations/offers.ts';
import { isBrought, type FilePart, type Thing } from '../../../both/line/offers.ts';
import type { Chance, Clock } from '../../../both/time/offers.ts';
import type { Seal } from '../domain/key.ts';
import { apartOf, callsApart, folderFor, callSumsIn, goesApart, isMessage, wasApart } from '../domain/apart.ts';
import { isFile, sumsOf, textSum, thingSum, wordsSum, type Piece } from '../domain/piece.ts';
import type { Files } from '../ports/files.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { firstKeys, keep, sumsIn } from './keep.ts';

/**
 * A key never opens another thing. A file keeps its own when its text changes, and takes it along to a new name. So what comes
 * under the old name after that is another file, and gets one of its own.
 */
async function keysFor(register: Register, seal: Seal, area: string, piece: Pick<Piece, 'source' | 'place' | 'id' | 'sum' | 'text'>) {
  // What an older archive hands over has the key that it has from its own source, so one key opens it whichever of the two came first.
  const first = firstKeys(seal, { ...standOf(piece), sum: piece.sum });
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

type Kept = { records: Records; register: Register; places: Places };
/** Whether the area has it, kept apart or not. */
export const isKnown = async (register: Register, area: string, sum: string) => await register.numberOf(area, sum) !== undefined || await register.numberOf(apartOf(area), sum) !== undefined;

/** The pieces of an area that hold one of these calls, by the files in which they lie. */
const withCalls = async ({ records, register }: Kept, area: string, calls: string[]) =>
  Promise.all((await register.withCalls(area, calls)).map(async ({ file, numbers }) => ({ file, pieces: await records.these(area, file, numbers) })));

/**
 * The area is the one the leave is for, whatever the thing says. `here` says that it is on the disk, with each file that it names.
 * What holds an ID number goes apart, with the command that brought it: then it says `apart`, which no computer may hear, and `letGo` has to follow. `isWithApart` knows of what comes together with this which calls go there.
 */
export async function takeIn(ports: { clock: Clock; chance: Chance; here: string; records: Records; files: Files; register: Register; places: Places }, leave: MayBring, computer: string, thing: Thing, isWithApart = callsApart([thing])) {
  const { source, place, id, version, said, names, files = [], project, text } = thing;
  const area = folderFor(signOf(areaBroughtTo(leave)), source);
  const apart = apartOf(area);
  let hasFileApart = false;
  for (const one of files) {
    if (!isBrought(one)) continue;
    // A picture that is named in another way than as one that was looked at may be the person's, and stays as it came.
    if (!(source === 't3' && one.of === LOOKED_AT) && await ports.files.askWhole(area, one.sum)) return 'no-file';
    if (await ports.files.has(area, one.sum)) {
      if (!wasApart(thing)) continue;
      await ports.files.setApart(area, one.sum);
    }
    if (!await ports.files.has(apart, one.sum)) return 'no-file';
    hasFileApart = true;
  }
  const named = { source, place, id, version, names, ...files.length ? { files } : {}, sum: textSum(text) };
  const sums = sumsOf(named);
  const stands = async (where: string) => {
    const numbersOf = (all: string[]) => Promise.all(all.map((sum) => ports.register.numberOf(where, sum)));
    const [[number, ...others], moreBefore] = [await numbersOf(sums.thing), await numbersOf(sums.more)];
    return number !== undefined && others.every((one) => one === number) && !moreBefore.includes(undefined);
  };
  // One that brings a further name or file comes in again whole, and one that lost a file since brings nothing new: for a piece without its text would be the newest of a file.
  if (await stands(area)) return 'here';
  if (await stands(apart)) return 'apart';
  const seal = await ports.records.seal(ports.chance, ports.here);
  const holds = holdsOf(source, text);
  const calls = isFile(source) ? [] : callSumsIn({ source, place, holds });
  // What belongs to a call of which something lies apart goes there too: a command behind its result, and a later text of the same row, whose result may be cut by then.
  const goes = goesApart(thing) || isWithApart({ source, place, holds }) || (await ports.register.withCalls(apart, calls)).length > 0 || hasFileApart && !isMessage(thing);
  const where = goes ? apart : area;
  const piece = { ...named, ...await keysFor(ports.register, seal, where, { ...named, text }), ...project === undefined ? {} : { project }, computer, said, came: ports.clock.now(), holds, text };
  // First, so that they stand there before the newer text of the same row. `letGo` takes them out of the area.
  for (const { pieces } of goes ? await withCalls(ports, area, calls) : []) {
    for (const { number: _, ...one } of pieces) {
      if (await ports.register.numberOf(apart, sumsOf(one).thing[0]!) !== undefined) continue;
      const put = await ports.records.add(apart, one);
      if (put !== 'unreadable') await keep(ports, seal, apart, [{ ...one, ...put }]);
    }
  }
  const put = await ports.records.add(where, piece);
  if (put === 'unreadable') return put;
  await keep(ports, seal, where, [{ ...piece, ...put }]);
  return goes ? 'apart' : 'here';
}

/** Takes an entry out of the index of an area, whose file of the records is read up to that number then. `full`: there was no room, and nothing changed. */
export type Hide = (area: string, file: string, numbers: number[], upTo: number) => Promise<'full' | void>;
/**
 * Once this thing went apart, takes the commands to which it belongs out of the ordinary records, where they may have stood for
 * long. Asked once all of it is on the disk. The index goes first, so that no answer names what is not there. False when it has to be asked again.
 */
export async function letGo(ports: Kept & { chance: Chance; here: string; hide: Hide }, leave: MayBring, { source, place, text }: Thing) {
  const area = folderFor(signOf(areaBroughtTo(leave)), source);
  const calls = isFile(source) ? [] : callSumsIn({ source, place, holds: holdsOf(source, text) });
  if (!calls.length) return true;
  const seal = await ports.records.seal(ports.chance, ports.here);
  for (const { file, pieces } of await withCalls(ports, area, calls)) {
    const gone = pieces.map((one) => ({ number: one.number, sums: [...sumsIn(one), ...callSumsIn(one)] }));
    const numbers = gone.map(({ number }) => number);
    if (!numbers.length) continue;
    const upTo = await ports.register.highestIn(area, file, numbers);
    if (await ports.hide(area, file, numbers, upTo) === 'full') return false;
    await ports.register.remove(area, file, gone, upTo);
    if (await ports.records.remove(area, file, numbers)) continue;
    // Somebody reads the file. The register has to know of them again, or nobody would find them the next time.
    await keep(ports, seal, area, pieces.map((one) => ({ ...one, file })));
    return false;
  }
  return true;
}

/** Puts a part of a file to the others that came, and says how many bytes are there from its beginning. */
export const takePart = (files: Files, leave: MayBring, { source, sum, size, from, bytes, apart }: FilePart) => files.put(folderFor(signOf(areaBroughtTo(leave)), source), { sum, size, from, bytes: Buffer.from(bytes, 'base64'), ...apart ? { apart } : {} });
