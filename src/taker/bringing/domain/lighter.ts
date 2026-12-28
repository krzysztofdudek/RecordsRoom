import { fieldsOf, fromJson } from '../../../both/json.ts';
import { LONGEST_MESSAGE } from '../../../both/line/offers.ts';
import type { Offered } from '../../sources/offers.ts';
import { sumOf } from './copy.ts';
import { AROUND } from './delivery.ts';

/** The most that a thing can take in a message. Its text is JSON, so no sign of it becomes more than two there. */
export const sizeOf = ({ text, names, files }: Pick<Offered, 'text' | 'names' | 'files'>) => 2 * Buffer.byteLength(text) + AROUND + JSON.stringify([names, files]).length;

/** A thing as it goes to the store. As long as no message holds it, its longest text goes beside it, as a file with the name of the field. `beside` has the bytes of these. */
export function lighter(one: Offered): { one: Offered; beside: ReadonlyMap<string, Uint8Array> } {
  const beside = new Map<string, Uint8Array>();
  let light = one;
  while (sizeOf(light) > LONGEST_MESSAGE) {
    const thing = fieldsOf(fromJson(light.text));
    const [longest] = Object.entries(thing).filter((field): field is [string, string] => typeof field[1] === 'string' && field[1] !== '').toSorted(([, a], [, b]) => b.length - a.length);
    if (!longest) break;
    const [name, words] = longest;
    const bytes = Buffer.from(words);
    beside.set(name, bytes);
    const { [name]: _, ...rest } = thing;
    light = { ...light, files: [...light.files, { name, sum: sumOf(bytes), size: bytes.length }], text: JSON.stringify(rest) };
  }
  return { one: light, beside };
}
