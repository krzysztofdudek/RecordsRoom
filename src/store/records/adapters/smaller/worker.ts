// What the program for one picture does. It opens nothing itself: what it reads is its input, and the one file it writes was
// opened for it under the number 3.
import { writeSync } from 'node:fs';
import { createInflate } from 'node:zlib';
import decode from '@jsquash/webp/decode.js';
import encode from '@jsquash/webp/encode.js';
import { LIMITS, pngParts, pointsOf } from '../../domain/png.ts';
import { STAYS } from './codes.ts';

const OUT = 3;
const QUALITY = 80;

async function read() {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of process.stdin) {
    size += (part as Buffer).length;
    if (size > LIMITS.bytes) return undefined;
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts);
}

/** All points of a PNG, unpacked piece by piece, and never more than width and height allow. */
async function pointsIn(bytes: Uint8Array) {
  const png = pngParts(bytes);
  if (!png) return undefined;
  const into = pointsOf(png);
  const unpack = createInflate();
  try {
    const taken = (async () => {
      for await (const part of unpack) if (!into.take(part as Buffer)) return false;
      return true;
    })();
    for (const part of png.data) {
      if (unpack.destroyed) break;
      if (!unpack.write(part)) await Promise.race([new Promise((done) => { unpack.once('drain', done); unpack.once('close', done); }), taken]);
    }
    if (!unpack.destroyed) unpack.end();
    if (!await taken) return undefined;
  } catch (error) {
    // What zlib cannot unpack is damaged. Anything else is a fault of this program.
    if (!(error as NodeJS.ErrnoException).code?.startsWith('Z_')) throw error;
    return undefined;
  } finally {
    unpack.destroy();
  }
  const points = into.all();
  return points && { data: points, width: png.width, height: png.height };
}

async function make() {
  const bytes = await read();
  const picture = bytes && await pointsIn(bytes);
  if (!picture) return STAYS;
  const made = new Uint8Array(await encode(picture as unknown as ImageData, { quality: QUALITY, low_memory: 1 }));
  if (made.length >= bytes.length) return STAYS;
  for (let at = 0; at < made.length;) at += writeSync(OUT, made, at);
  return 0;
}

async function back(width: number, height: number) {
  const bytes = await read();
  if (!bytes) return STAYS;
  const found = await decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer);
  return found.width === width && found.height === height ? 0 : STAYS;
}

/** `make`, or `back <width> <height>`. The code it ends with says what came of it. */
export const work = async ([mode, width, height]: string[]) => mode === 'make' ? make() : mode === 'back' ? back(Number(width), Number(height)) : 1;
