import type { DiskRoom } from '../../../../src/both/room/ports/disk-room.ts';
/** A disk of this size, and what lies on it. */
export const roomOn = (disk: { size: number; used(): number }): DiskRoom => ({ free: async () => Math.max(0, disk.size - disk.used()) });
