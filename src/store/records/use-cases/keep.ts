import { placeSum, sumsOf, type Noted } from '../domain/piece.ts';
import type { Places } from '../ports/places.ts';
import type { Register } from '../ports/register.ts';

/** Notes what is in the records. The register comes last, for it says that both are complete. */
export async function keep({ places, register }: { places: Places; register: Register }, area: string, all: Noted[]) {
  await places.add(area, all.map((one) => ({ sum: placeSum(one), computer: one.computer, number: one.number })));
  await register.add(area, all.flatMap((one) => Object.values(sumsOf(one)).flat().map((sum) => ({ sum, number: one.number, file: one.file }))));
}
