/** So much of a disk stays free, in bytes, where no card of a computer says otherwise. */
export const FLOOR = 10_000_000_000;

const GIB = 1024 ** 3;
/** What stays free while an older archive comes in, by what the person wrote on this computer, a number of GiB. Without a word it is this much, and beside one that is no number nothing of an older archive comes in: it may have been meant as more. */
export const olderFloorFrom = (text: string | undefined) => text === undefined ? 45 * GIB : /^\s*\d+(\.\d+)?\s*$/.test(text) ? Number(text) * GIB : Infinity;
