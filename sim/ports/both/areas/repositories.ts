import type { Found, Repositories } from '../../../../src/both/areas/ports/repositories.ts';
/** What stands on a disk: where repositories begin, with their addresses or `closed` when nobody can read them, and the folders that are gone. All others are there. */
export type Folders = { repositories: Map<string, string[] | 'closed'>; gone: Set<string> };
export const newFolders = (): Folders => ({ repositories: new Map(), gone: new Set() });

export const repositoriesOn = ({ repositories, gone }: Folders, home: string): Repositories => ({
  of: async (folder): Promise<Found> => {
    const parts = folder.split('/');
    const above = parts.map((_, at) => parts.slice(0, parts.length - at).join('/')).filter(Boolean);
    if (!folder.startsWith('/')) return 'unknown';
    if (above.some((one) => gone.has(one))) return 'gone';
    const root = above.slice(0, above.includes(home) ? above.indexOf(home) : undefined).find((one) => repositories.has(one));
    const addresses = root === undefined ? undefined : repositories.get(root);
    return addresses === 'closed' ? 'unknown' : root === undefined || !addresses ? 'none' : { root, addresses };
  },
});
