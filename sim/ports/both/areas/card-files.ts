import { cardsFrom, filesOfBoth, type Cards } from '../../../../src/both/areas/domain/card.ts';
import { withFolders } from '../../../../src/both/areas/domain/whose.ts';
import type { CardFiles } from '../../../../src/both/areas/ports/card-files.ts';
/** As they lie on the disk. */
const written = (files: Record<string, unknown>) => Object.fromEntries(Object.entries(files).map(([name, card]) => [name, JSON.stringify(card) ?? '{ "area": 1,']));
/** The files of the cards folder by name. `undefined` is a torn one. `links` says where a folder really stands. `older` are those in the folder of before, and `shut` a folder that cannot be listed. */
export const cardsOf = (files: Record<string, unknown> | 'shut', here: string, home?: string, links: Record<string, string> = {}, older?: Record<string, unknown> | 'shut'): CardFiles => {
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
    if (older !== undefined || files === 'shut') {
      const all = cardsFrom(filesOfBoth(([['.oma', files], ['.config', older ?? {}]] as const).map(([path, its]) => its === 'shut' ? { path } : { path, files: written(its) })), here);
      return home === undefined ? all : withFolders(all, home, namesOf);
    }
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
