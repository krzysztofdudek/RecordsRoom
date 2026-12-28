import type { Entry, Outside } from '../../../both/answers/offers.ts';

/** Half a sign is no sign. */
const cutAt = (text: string, at: number) => /[\ud800-\udbff]/.test(text.charAt(at - 1)) ? at - 1 : at;
/** The name of a conversation may be its whole first message. */
const LONGEST_TITLE = 200;
export const titleOf = ({ outside }: Outside): Outside => ({ outside: outside.length > LONGEST_TITLE ? `${outside.slice(0, cutAt(outside, LONGEST_TITLE))}…` : outside });

/** Of entries that are longer together than `most`, the first letters of them. `from`: so many were given before. */
export function partOf(entries: Entry[], from: number, most: number): Entry[] {
  let [skip, left] = [from, most];
  return entries.flatMap(({ text, ...entry }) => {
    const whole = text?.outside ?? '';
    const start = cutAt(whole, Math.min(skip, whole.length));
    skip -= start;
    if (left <= 0 || from > 0 && start === whole.length) return [];
    const part = whole.slice(start, cutAt(whole, start + left));
    left -= part.length;
    return [{ ...entry, ...start ? { on: true as const } : {}, ...part ? { text: { outside: part } } : {} }];
  });
}
export const lettersOf = (entries: Entry[]) => entries.reduce((so, { text }) => so + (text?.outside.length ?? 0), 0);
