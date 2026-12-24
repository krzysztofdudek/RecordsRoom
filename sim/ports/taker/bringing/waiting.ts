import type { Conversation, Copy } from '../../../../src/taker/bringing/domain/copy.ts';
import type { Waiting } from '../../../../src/taker/bringing/ports/waiting.ts';

/** The taker's folder. Everything on it is text or bytes, as on a disk. `spoiled` copies are not given back as they were written. `loose` are bytes that are gone and still take room. On a `full` one nothing is written, or only nothing given back. */
export type TakersDisk = { next: number; copies: Map<number, { about: string; parts: { start: number; bytes: Uint8Array }[] }>; conversations: Map<string, string>; spoiled: Set<number>; full: boolean | 'to shrink'; loose: number; aside: number };
export const newDisk = (): TakersDisk => ({ next: 1, copies: new Map(), conversations: new Map(), spoiled: new Set(), full: false, loose: 0, aside: 0 });
export const usedOn = ({ copies, loose }: TakersDisk) => [...copies.values()].flatMap(({ parts }) => parts).reduce((so, { bytes }) => so + bytes.length, loose);

export const waitingOn = (disk: () => TakersDisk): Waiting => ({
  all: async () => ({
    copies: [...disk().copies].map(([number, { about }]) => ({ ...JSON.parse(about) as Copy, number })),
    conversations: new Map([...disk().conversations].map(([id, about]) => [id, JSON.parse(about) as Conversation])),
    aside: disk().aside,
  }),
  keep: async ({ number: known, ...about }, bytes) => {
    const on = disk();
    if (on.full === true) return 'full';
    const number = known || on.next++;
    const parts = on.copies.get(number)?.parts ?? [];
    on.copies.set(number, { about: JSON.stringify(about), parts: bytes?.length ? [...parts, { start: about.read - bytes.length, bytes: Uint8Array.from(bytes) }] : parts });
    return number;
  },
  knows: async (id, about) => {
    if (disk().full === true) return 'full';
    disk().conversations.set(id, JSON.stringify(about));
    return 'known';
  },
  read: async (number, from) => {
    const { about, parts } = disk().copies.get(number)!;
    if (from >= (JSON.parse(about) as Copy).read) return new Uint8Array();
    const part = parts.find(({ start, bytes }) => start <= from && start + bytes.length > from);
    return !part || disk().spoiled.has(number) ? 'damaged' : part.bytes.subarray(from - part.start);
  },
  letGo: async ({ number, ...about }) => {
    const on = disk();
    if (on.full === true) return 'full';
    const { parts } = on.copies.get(number)!;
    const [gone, stay] = [parts.filter(({ start, bytes }) => start + bytes.length <= about.kept), parts.filter(({ start, bytes }) => start + bytes.length > about.kept)];
    on.copies.set(number, { about: JSON.stringify(about), parts: stay });
    on.loose += gone.reduce((so, { bytes }) => so + bytes.length, 0);
    return 'gone';
  },
  shrink: async () => { if (!disk().full) disk().loose = 0; },
});
