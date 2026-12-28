import { areaBroughtTo, signOf, type MayBring } from '../../../both/areas/offers.ts';
import { holdsOf } from '../../../both/conversations/offers.ts';
import type { Thing } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { sumsOf, textSum } from '../domain/piece.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { keep } from './keep.ts';

/** The area is the one the leave is for, whatever the thing says. `here` says that it is on the disk. */
export async function takeIn(ports: { clock: Clock; records: Records; register: Register; places: Places }, leave: MayBring, computer: string, thing: Thing) {
  const area = signOf(areaBroughtTo(leave));
  const { source, place, id, version, said, names, project, text } = thing;
  const named = { source, place, id, version, names, sum: textSum(text) };
  const sums = sumsOf(named);
  const numbersOf = (all: string[]) => Promise.all(all.map((sum) => ports.register.numberOf(area, sum)));
  const [[number, ...others], namedBefore] = [await numbersOf(sums.thing), await numbersOf(sums.names)];
  // One that brings a further name comes in again whole, for a piece without its text would be the newest of a file.
  if (number !== undefined && others.every((one) => one === number) && !namedBefore.includes(undefined)) return 'here';
  const piece = { ...named, ...project === undefined ? {} : { project }, computer, said, came: ports.clock.now(), holds: holdsOf(source, text), text };
  const put = await ports.records.add(area, piece);
  if (put === 'unreadable') return put;
  await keep(ports, area, [{ ...piece, ...put }]);
  return 'here';
}
