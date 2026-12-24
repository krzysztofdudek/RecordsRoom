import { cardsFrom } from '../../../../src/both/areas/domain/card.ts';
import { withFolders } from '../../../../src/both/areas/domain/whose.ts';
import type { CardFiles } from '../../../../src/both/areas/ports/card-files.ts';
/** The files of the cards folder by name. `undefined` is a torn one. `links` says where a folder really stands. */
export const cardsOf = (files: Record<string, unknown>, here: string, home?: string, links: Record<string, string> = {}): CardFiles => {
  const real = (folder: string): string => {
    const link = Object.keys(links).find((one) => folder === one || folder.startsWith(`${one}/`));
    return link === undefined ? folder : real(`${links[link]}${folder.slice(link.length)}`);
  };
  const namesOf = (folder: string) => [folder, real(folder)];
  return {
    read: async () => {
      const all = cardsFrom(files, here);
      return home === undefined ? all : withFolders(all, home, namesOf);
    },
    namesOf: async (folder) => namesOf(folder),
  };
};
