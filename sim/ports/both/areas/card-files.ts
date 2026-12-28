import { cardsFrom, type Cards } from '../../../../src/both/areas/domain/card.ts';
import { withFolders } from '../../../../src/both/areas/domain/whose.ts';
import type { CardFiles } from '../../../../src/both/areas/ports/card-files.ts';
/** The files of the cards folder by name. `undefined` is a torn one. `links` says where a folder really stands. */
export const cardsOf = (files: Record<string, unknown>, here: string, home?: string, links: Record<string, string> = {}): CardFiles => {
  const ledTo = (folder: string): string[] => {
    const link = Object.keys(links).find((one) => folder === one || folder.startsWith(`${one}/`));
    const to = link === undefined ? undefined : `${links[link]}${folder.slice(link.length)}`;
    return to === undefined ? [] : [to, ...ledTo(to)];
  };
  const namesOf = (folder: string) => {
    const all = [folder, ...ledTo(folder)];
    return all.length === 1 ? [folder, folder] : all;
  };
  // A look finds the same files nearly each time, and what stands in one never changes: another card is another object.
  let last: { of: [string, unknown][]; led: string; all: Cards } | undefined;
  const read = () => {
    const of = Object.entries(files);
    const led = JSON.stringify(links);
    if (last?.led !== led || last.of.length !== of.length || of.some(([file, said], n) => last?.of[n]![0] !== file || last.of[n]![1] !== said)) {
      const all = cardsFrom(files, here);
      last = { of, led, all: home === undefined ? all : withFolders(all, home, namesOf) };
    }
    return last.all;
  };
  return {
    read: async () => read(),
    namesOf: async (folder) => namesOf(folder),
  };
};
