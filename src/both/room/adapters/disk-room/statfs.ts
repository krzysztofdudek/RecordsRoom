import { statfs } from 'node:fs/promises';
import type { DiskRoom } from '../../ports/disk-room.ts';
export const roomAt = (folder: string): DiskRoom => ({
  free: async () => {
    const { bavail, bsize } = await statfs(folder);
    return bavail * bsize;
  },
});
