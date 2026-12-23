import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { keep } from './keep.ts';

const AT_ONCE = 20_000;

/**
 * Completes the register and the places from the records. When a file holds less than was noted, something is lost, and the
 * register is made anew: what is gone is unknown then, and is taken in when it is brought again.
 */
export async function catchUp({ records, register, places }: { records: Records; register: Register; places: Places }) {
  for (const area of await records.areas()) {
    const held = await records.files(area);
    const lost = Object.entries(await register.files(area)).some(([file, number]) => (held[file] ?? 0) < number);
    // While a file may not be opened, the register alone knows what is in it. It waits for the start at which that is mended.
    if (lost && !Object.values(held).includes(Infinity)) await register.clear(area);
    await records.expect(area, await register.files(area));
    let from = Math.min(Math.max(0, ...Object.values(await register.files(area))), await places.upTo(area));
    for (let some = await records.notedAfter(area, from, AT_ONCE); some.length; some = await records.notedAfter(area, from, AT_ONCE)) {
      await keep({ places, register }, area, some);
      from = some.at(-1)!.number;
    }
  }
}
