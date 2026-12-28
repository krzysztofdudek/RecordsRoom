import type { Found, Repositories, Root } from '../../../../src/both/areas/ports/repositories.ts';
/** What stands on a disk: where repositories begin, with their addresses or `closed` when nobody can read them, the worktrees, each with the repository that it was made from, and the folders that are gone. All others are there. */
export type Folders = { repositories: Map<string, string[] | 'closed'>; worktrees: Map<string, string>; gone: Set<string> };
export const newFolders = (): Folders => ({ repositories: new Map(), worktrees: new Map(), gone: new Set() });

export const repositoriesOn = ({ repositories, worktrees, gone }: Folders, home: string): Repositories => ({
  of: async (folder): Promise<Found> => {
    const above = (place: string) => {
      const parts = place.split('/');
      return parts.map((_, at) => parts.slice(0, parts.length - at).join('/')).filter(Boolean);
    };
    if (!folder.startsWith('/')) return 'unknown';
    if (above(folder).some((one) => gone.has(one))) return 'gone';
    const all = new Map<string, readonly string[]>();
    const places = [{ place: folder, from: folder }];
    for (const { place, from } of places) {
      const roots = above(from);
      for (const root of roots.slice(0, roots.includes(home) ? roots.indexOf(home) : undefined)) {
        const main = worktrees.get(root);
        if (all.has(root) || !repositories.has(root) && main === undefined) continue;
        const addresses = repositories.get(main ?? root) ?? 'closed';
        if (addresses === 'closed') return 'unknown';
        all.set(root, addresses);
        if (main !== undefined) places.push({ place: `${main}${place.slice(root.length)}`, from: main });
      }
    }
    const also = places.slice(1).map(({ place }) => place);
    const [nearest, ...around] = [...all].map(([root, addresses]): Root => ({ root, addresses }));
    return nearest ? { ...nearest, ...around.length ? { around } : {}, ...also.length ? { also } : {} } : 'none';
  },
});
