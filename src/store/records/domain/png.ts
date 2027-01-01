/** A PNG, read as far as its points: header, limits, chunks and filters. Whatever is not as the form says is no picture here, and stays as it is. */
export type Head = { width: number; height: number; depth: number; colour: number };
export type Parts = Head & { data: Uint8Array[]; palette?: Uint8Array; clear?: Uint8Array };

/** More of any of these, and it stays. WebP has no more points for a side. */
export const LIMITS = { bytes: 100_000_000, side: 16_383, points: 32_000_000 };
/** So many bytes tell what kind of picture it is. */
export const HEAD = 33;

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const DEPTHS: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
  return c >>> 0;
});
function crcOf(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (let at = 0; at < bytes.length; at++) c = CRC[(c ^ bytes[at]!) & 255]! ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
}
const numberAt = (bytes: Uint8Array, at: number) => (bytes[at]! * 0x1000000 + (bytes[at + 1]! << 16) + (bytes[at + 2]! << 8) + bytes[at + 3]!);
const nameAt = (bytes: Uint8Array, at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);

/** The chunk that begins here, or nothing when it ends too early or is not what was written. */
function chunkAt(bytes: Uint8Array, at: number) {
  if (at + 12 > bytes.length) return undefined;
  const length = numberAt(bytes, at);
  const end = at + 12 + length;
  if (end > bytes.length || crcOf(bytes.subarray(at + 4, end - 4)) !== numberAt(bytes, end - 4)) return undefined;
  return { name: nameAt(bytes, at + 4), data: bytes.subarray(at + 8, end - 4), end };
}

/** From its first bytes. Nothing for what is no PNG, is interlaced or has too many points. */
export function pngHead(bytes: Uint8Array): Head | undefined {
  if (bytes.length < HEAD || SIGNATURE.some((one, n) => bytes[n] !== one)) return undefined;
  const first = chunkAt(bytes.subarray(0, HEAD), 8);
  if (first?.name !== 'IHDR' || first.data.length !== 13) return undefined;
  const [width, height] = [numberAt(first.data, 0), numberAt(first.data, 4)];
  const [depth, colour, packing, filtering, interlaced] = [8, 9, 10, 11, 12].map((at) => first.data[at]!) as [number, number, number, number, number];
  if (!width || !height || width > LIMITS.side || height > LIMITS.side || width * height > LIMITS.points) return undefined;
  if (!DEPTHS[colour]?.includes(depth) || packing || filtering || interlaced) return undefined;
  return { width, height, depth, colour };
}

/** All of a file. Nothing for one that moves, is damaged, ends too early or holds more behind its end. */
export function pngParts(bytes: Uint8Array): Parts | undefined {
  const head = bytes.length > LIMITS.bytes ? undefined : pngHead(bytes);
  if (!head) return undefined;
  const data: Uint8Array[] = [];
  let palette: Uint8Array | undefined;
  let clear: Uint8Array | undefined;
  let last = 'IHDR';
  for (let at = HEAD; ;) {
    const chunk = chunkAt(bytes, at);
    if (!chunk) return undefined;
    const { name } = chunk;
    if (name === 'IDAT') {
      if (data.length && last !== 'IDAT') return undefined;
      data.push(chunk.data);
    } else if (name === 'PLTE') {
      if (palette || data.length || clear || [0, 4].includes(head.colour) || !chunk.data.length || chunk.data.length % 3 || chunk.data.length > 768) return undefined;
      palette = chunk.data;
    } else if (name === 'tRNS') {
      const fits = head.colour === 0 ? chunk.data.length === 2 : head.colour === 2 ? chunk.data.length === 6 : head.colour === 3 && palette !== undefined && chunk.data.length <= palette.length / 3;
      if (clear || data.length || !fits) return undefined;
      clear = chunk.data;
    } else if (name === 'IEND') {
      if (chunk.data.length || chunk.end !== bytes.length || !data.length || head.colour === 3 && !palette) return undefined;
      return { ...head, data, ...palette ? { palette } : {}, ...clear ? { clear } : {} };
    } else if (name === 'acTL' || /^[A-Z]/.test(name)) return undefined;
    last = name;
    at = chunk.end;
  }
}

/** Four bytes for each point, red, green, blue and how much is hidden, from the rows as they come out of the unpacking. */
export function pointsOf({ width, height, depth, colour, palette, clear }: Parts) {
  const bits = CHANNELS[colour]! * depth;
  const rowBytes = Math.ceil(width * bits / 8);
  const step = Math.max(1, bits >> 3);
  const points = new Uint8Array(width * height * 4);
  let row = new Uint8Array(rowBytes);
  let before = new Uint8Array(rowBytes);
  let [y, filled, filter, isWrong] = [0, -1, 0, false];
  const key = clear && colour !== 3 ? Array.from({ length: clear.length / 2 }, (_, n) => clear[2 * n]! << 8 | clear[2 * n + 1]!) : undefined;

  const unfilter = () => {
    for (let at = 0; at < rowBytes; at++) {
      const left = at >= step ? row[at - step]! : 0;
      const up = before[at]!;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = left + up >> 1;
      else if (filter === 4) {
        const corner = at >= step ? before[at - step]! : 0;
        const guess = left + up - corner;
        const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
        add = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      row[at] = row[at]! + add;
    }
  };

  /** The sample of this number in the row, in its own depth. */
  const sample = (n: number) => depth === 8 ? row[n]! : depth === 16 ? row[2 * n]! << 8 | row[2 * n + 1]! : row[n * depth >> 3]! >> 8 - depth - (n * depth & 7) & (1 << depth) - 1;
  const eight = (value: number) => depth === 8 ? value : depth === 16 ? value >> 8 : value * (255 / ((1 << depth) - 1));

  const paint = () => {
    const channels = CHANNELS[colour]!;
    let to = y * width * 4;
    for (let x = 0; x < width; x++, to += 4) {
      const first = sample(x * channels);
      if (colour === 3) {
        if (first * 3 >= palette!.length) return void (isWrong = true);
        points[to] = palette![first * 3]!;
        points[to + 1] = palette![first * 3 + 1]!;
        points[to + 2] = palette![first * 3 + 2]!;
        points[to + 3] = clear?.[first] ?? 255;
        continue;
      }
      const grey = colour === 0 || colour === 4;
      const second = grey ? first : sample(x * channels + 1);
      const third = grey ? first : sample(x * channels + 2);
      points[to] = eight(first);
      points[to + 1] = eight(second);
      points[to + 2] = eight(third);
      points[to + 3] = colour === 4 ? eight(sample(x * channels + 1)) : colour === 6 ? eight(sample(x * channels + 3))
        : key && first === key[0] && (grey || second === key[1] && third === key[2]) ? 0 : 255;
    }
  };

  return {
    /** False when this is more than width and height allow, or a row is not as the form says. */
    take(bytes: Uint8Array) {
      for (let at = 0; at < bytes.length && !isWrong;) {
        if (y === height) isWrong = true;
        else if (filled < 0) {
          filter = bytes[at++]!;
          filled = 0;
          if (filter > 4) isWrong = true;
        } else {
          const some = Math.min(rowBytes - filled, bytes.length - at);
          row.set(bytes.subarray(at, at + some), filled);
          filled += some;
          at += some;
          if (filled < rowBytes) continue;
          unfilter();
          paint();
          [row, before] = [before, row];
          [y, filled] = [y + 1, -1];
        }
      }
      return !isWrong;
    },
    /** All points, or nothing when rows are missing. */
    all: () => !isWrong && y === height ? points : undefined,
  };
}
