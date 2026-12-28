import { keyOf, type Seal } from '../domain/key.ts';
import { areaAround, callSumsIn, isOlder } from '../domain/apart.ts';
import { isFile, nameSum, placeSum, sumsOf, wordsSum, type Noted } from '../domain/piece.ts';
import type { Places } from '../ports/places.ts';
import type { Register } from '../ports/register.ts';

/** The key that a thing gets when it comes here first, and that of its conversation. */
export const firstKeys = (seal: Seal, { source, place, id, sum }: Pick<Noted, 'source' | 'place' | 'id' | 'sum'>) =>
  isFile(source) ? { key: keyOf(seal, source, place, id, sum) } : { key: keyOf(seal, source, place, id), within: keyOf(seal, source, place) };

/** All by which the register finds it. */
export const sumsIn = (one: Pick<Noted, 'source' | 'place' | 'id' | 'version' | 'names' | 'files' | 'sum'>) => [...Object.values(sumsOf(one)).flat(), ...(one.names ?? []).map(nameSum), ...isFile(one.source) ? [wordsSum(one)] : []];

/** Notes what is in the records. An older archive names the area of each thing itself, so where a place stood before says nothing of it. The register comes last, for it says that both are complete. A piece of an earlier release has no key, and gets the one that it would have had. */
export async function keep({ places, register }: { places: Places; register: Register }, seal: Seal, area: string, all: Noted[], isMore = false) {
  if (!isOlder(area)) await places.add(areaAround(area), all.map((one) => ({ sum: placeSum(one), computer: one.computer, number: one.number })), area);
  await register.add(area, all.flatMap((one) => sumsIn(one).map((sum) => ({ sum, number: one.number, file: one.file }))), all.map((one) => {
    const { number, file, came, computer, key, within } = one;
    const calls = callSumsIn(one);
    return { number, file, came, computer, ...calls.length ? { calls } : {}, ...key === undefined ? firstKeys(seal, one) : { key, ...within === undefined ? {} : { within } } };
  }), isMore);
}
