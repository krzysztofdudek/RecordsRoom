import { createHash } from 'node:crypto';
import type { SourceFolders } from '../../../../src/taker/collections/ports/source-folders.ts';

/** The folders of a computer: the text of each file by its whole path, and when it was saved. `left` is what Git leaves out. */
export type FoldersThere = Map<string, { text: string; changed: string; left?: true; shut?: true }>;

export const foldersOf = (there: FoldersThere): SourceFolders => ({
  list: async (folder, all) => {
    const found = [...there].filter(([path]) => path.startsWith(`${folder}/`));
    if (!found.length) return undefined;
    return { ...found.some(([, one]) => one.shut) ? { isPart: true as const } : {}, files: found.filter(([, one]) => !one.shut).map(([path, one]) => ({ path: path.slice(folder.length + 1), one })).filter(({ path, one }) => (all || !one.left) && !path.split('/').slice(0, -1).some((name) => name.startsWith('.') || name === 'node_modules'))
      .map(({ path, one }) => ({ path, size: Buffer.byteLength(one.text), changed: one.changed })) };
  },
  read: async (folder, path, most) => {
    const one = there.get(`${folder}/${path}`);
    if (!one) return undefined;
    const bytes = Buffer.from(one.text);
    return { sum: createHash('sha256').update(bytes).digest('hex'), ...bytes.length <= most ? { bytes } : {} };
  },
});
