// Invented PNG files, as the form says them.
import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function chunk(name: string, data: Uint8Array = Buffer.alloc(0)) {
  const all = Buffer.alloc(12 + data.length);
  all.writeUInt32BE(data.length);
  all.write(name, 4, 'latin1');
  all.set(data, 8);
  all.writeUInt32BE(crc32(all.subarray(4, 8 + data.length)), 8 + data.length);
  return all;
}

export function head(width: number, height: number, depth = 8, colour = 2, interlaced = 0) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width);
  data.writeUInt32BE(height, 4);
  data.set([depth, colour, 0, 0, interlaced], 8);
  return chunk('IHDR', data);
}

export const joined = (...chunks: Buffer[]) => Buffer.concat([SIGNATURE, ...chunks]);

/** `rows` are the samples of each row as they are packed, and `filters` turns each of them into what a filter of that number leaves. */
export function png({ width, height, depth = 8, colour = 2, rows, filter = 0, extra = [] as Buffer[] }: { width: number; height: number; depth?: number; colour?: number; rows?: Buffer[]; filter?: number; extra?: Buffer[] }) {
  const channels = [1, 0, 3, 1, 2, 0, 4][colour]!;
  const bytes = Math.ceil(width * channels * depth / 8);
  const step = Math.max(1, channels * depth >> 3);
  const plain = rows ?? noise(bytes, height);
  const filtered = plain.flatMap((row, y) => {
    const out = Buffer.alloc(bytes + 1);
    out[0] = filter;
    const before = y ? plain[y - 1]! : Buffer.alloc(bytes);
    for (let at = 0; at < bytes; at++) {
      const [left, up, corner] = [at >= step ? row[at - step]! : 0, before[at]!, at >= step ? before[at - step]! : 0];
      const guess = left + up - corner;
      const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      const taken = [0, left, up, left + up >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter]!;
      out[at + 1] = row[at]! - taken;
    }
    return out;
  });
  return joined(head(width, height, depth, colour), ...extra, chunk('IDAT', deflateSync(Buffer.concat(filtered))), chunk('IEND'));
}

/** Rows of noise, the same on every run. */
export function noise(bytes: number, rows: number) {
  let some = 1;
  return Array.from({ length: rows }, () => Buffer.from(Array.from({ length: bytes }, () => (some = (some * 75 + 74) % 65_537) & 255)));
}
