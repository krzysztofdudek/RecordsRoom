import type { Conversation, Copy, Noted } from '../../../../src/taker/bringing/domain/copy.ts';
import type { Waiting } from '../../../../src/taker/bringing/ports/waiting.ts';

/** The taker's folder. Everything on it is text or bytes, as on a disk. `spoiled` copies are not given back as they were written. `loose` are bytes that are gone and still take room. On a `full` one nothing is written, or only nothing given back. */
export type TakersDisk = { next: number; copies: Map<number, { about: string; parts: { start: number; bytes: Uint8Array }[] }>; conversations: Map<string, string>; noted: Map<string, Map<string, Noted>>; spoiled: Set<number>; full: boolean | 'to shrink'; loose: number; aside: number };
export const newDisk = (): TakersDisk => ({ next: 1, copies: new Map(), conversations: new Map(), noted: new Map(), spoiled: new Set(), full: false, loose: 0, aside: 0 });
export const usedOn = ({ copies, loose }: TakersDisk) => [...copies.values()].flatMap(({ parts }) => parts).reduce((so, { bytes }) => so + bytes.length, loose);

export const waitingOn = (disk: () => TakersDisk): Waiting => ({
  all: async () => ({
    copies: [...disk().copies].map(([number, { about }]) => ({ ...JSON.parse(about) as Copy, number })),
    conversations: new Map([...disk().conversations].map(([id, about]) => [id, JSON.parse(about) as Conversation])),
    aside: disk().aside,
  }),
  keep: async ({ number: known, ...about }, bytes, rows) => {
    const on = disk();
    if (on.full === true) return 'full';
    const number = known || on.next++;
    const parts = on.copies.get(number)?.parts ?? [];
    on.copies.set(number, { about: JSON.stringify(about), parts: bytes?.length ? [...parts, { start: about.read - bytes.length, bytes: Uint8Array.from(bytes) }] : parts });
    const noted = on.noted.get(about.place) ?? new Map<string, Noted>();
    for (const [row, { stay, says }] of rows ?? []) noted.set(row, { stay: noted.get(row)?.stay ?? stay, says });
    if (rows?.size) on.noted.set(about.place, noted);
    return number;
  },
  noted: async (place, rows) => new Map([...disk().noted.get(place) ?? []].filter(([row]) => rows.includes(row))),
  forget: async (place) => {
    if (disk().full === true) return 'full';
    for (const [row, one] of disk().noted.get(place) ?? []) disk().noted.get(place)!.set(row, { ...one, says: '' });
    return 'forgotten';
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
