import { areaBroughtTo, signOf, type MayBring } from '../../../both/areas/offers.ts';
import type { Thing } from '../../../both/line/offers.ts';
import type { Clock } from '../../../both/time/offers.ts';
import { thingSum } from '../domain/piece.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { keep } from './keep.ts';

/** The area is the one the leave is for, whatever the thing says. `here` says that it is on the disk. */
export async function takeIn(ports: { clock: Clock; records: Records; register: Register; places: Places }, leave: MayBring, computer: string, thing: Thing) {
  const area = signOf(areaBroughtTo(leave));
  if (await ports.register.has(area, thingSum(thing))) return 'here';
  const { source, place, id, version, said, names, text } = thing;
  const piece = { source, place, id, version, computer, said, came: ports.clock.now(), names, text };
  const put = await ports.records.add(area, piece);
  if (put === 'unreadable') return put;
  await keep(ports, area, [{ ...piece, ...put }]);
  return 'here';
}
