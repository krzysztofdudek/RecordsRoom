import type { Chance } from '../../../both/time/offers.ts';
import type { Places } from '../ports/places.ts';
import type { Records } from '../ports/records.ts';
import type { Register } from '../ports/register.ts';
import { isOlder } from '../domain/apart.ts';
import { keep } from './keep.ts';

const AT_ONCE = 20_000;

/**
 * Completes the register and the places from the records. When a file holds less than was noted, something is lost, and the
 * register is made anew: what is gone is unknown then, and is taken in when it is brought again. The search still finds
 * what stood in a file that is damaged, so the keys of that stay.
 */
export async function catchUp({ records, register, places, chance, here }: { records: Records; register: Register; places: Places; chance: Chance; here: string }) {
  const seal = await records.seal(chance, here);
  for (const area of await records.areas()) {
    const held = await records.files(area);
    const lost = Object.entries(await register.files(area)).filter(([file, number]) => (held[file] ?? 0) < number).map(([file]) => file);
    // While a file may not be opened, the register alone knows what is in it. It waits for the start at which that is mended.
    if (lost.length && !Object.values(held).includes(Infinity)) {
      const damaged = [];
      for (const file of lost) if (await records.after(area, file, 0, 1) === 'damaged') damaged.push(file);
      await register.clear(area, damaged);
    }
    const noted = await register.files(area);
    await records.expect(area, noted);
    // One that was mended since then has lower numbers than the last that was noted.
    const missed = [];
    for (const [file, number] of Object.entries(held)) if (number < Infinity && number > (noted[file] ?? 0)) missed.push((await records.numberAfter(area, file, noted[file] ?? 0) ?? number) - 1);
    let from = Math.min(Math.max(0, ...Object.values(noted)), isOlder(area) ? Infinity : await places.upTo(area), ...missed);
    let isMade = await register.isMade(area);
    for (let some = await records.notedAfter(area, from, AT_ONCE); some.length || !isMade; some = await records.notedAfter(area, from, AT_ONCE)) {
      isMade = some.length < AT_ONCE;
      await keep({ places, register }, seal, area, some, !isMade);
      from = some.at(-1)?.number ?? from;
    }
  }
}
