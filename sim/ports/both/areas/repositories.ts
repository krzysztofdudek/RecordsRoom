import type { Found, Repositories } from '../../../../src/both/areas/ports/repositories.ts';
/** What stands on a disk: where repositories begin, with their addresses or `closed` when nobody can read them, the worktrees, each with the repository that it was made from, and the folders that are gone. All others are there. */
export type Folders = { repositories: Map<string, string[] | 'closed'>; worktrees: Map<string, string>; gone: Set<string> };
export const newFolders = (): Folders => ({ repositories: new Map(), worktrees: new Map(), gone: new Set() });

export const repositoriesOn = ({ repositories, worktrees, gone }: Folders, home: string): Repositories => ({
  of: async (folder): Promise<Found> => {
    const parts = folder.split('/');
    const above = parts.map((_, at) => parts.slice(0, parts.length - at).join('/')).filter(Boolean);
    if (!folder.startsWith('/')) return 'unknown';
    if (above.some((one) => gone.has(one))) return 'gone';
    const roots = above.slice(0, above.includes(home) ? above.indexOf(home) : undefined).filter((one) => repositories.has(one) || worktrees.has(one));
    const found = roots.map((root) => ({ root, main: worktrees.get(root), addresses: repositories.get(worktrees.get(root) ?? root) ?? 'closed' as const }));
    const also = found.flatMap(({ root, main }) => main === undefined ? [] : [`${main}${folder.slice(root.length)}`]);
    const [nearest] = found;
    if (!nearest) return 'none';
    return nearest.addresses === 'closed' || found.some(({ addresses }) => addresses === 'closed') ? 'unknown' : { root: nearest.root, addresses: nearest.addresses, ...also.length ? { also } : {} };
  },
});
