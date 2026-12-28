import { statfs } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { DiskRoom } from '../../ports/disk-room.ts';

const freeAt = async (folder: string) => {
  const { bavail, bsize } = await statfs(folder);
  return bavail * bsize;
};
/** Where this folder will stand when it is made again. */
async function freeAbove(folder: string): Promise<number> {
  try {
    return await freeAt(folder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(folder) === folder) throw error;
    return freeAbove(dirname(folder));
  }
}
/** The room on the disk of this folder. With a second one, that somebody may take away at any time, it is that of the fuller disk. */
export const roomAt = (folder: string, other?: string): DiskRoom => ({
  free: async () => Math.min(await freeAt(folder), other === undefined ? Infinity : await freeAbove(other)),
});
