import { createHash } from 'node:crypto';
import type { T3File } from '../../../both/conversations/offers.ts';
import { LONGEST_FILE, type FileOf } from '../../../both/line/offers.ts';
import { holdsKey, isCalledLikeKey, LONGEST_SIGN } from '../../documents/offers.ts';
import type { Named } from '../../sources/offers.ts';

export type Missing = Extract<FileOf, { not: string }>['not'];
/** The first bytes of a picture of each kind that a program shows: PNG, JPEG, GIF, WebP and its like, BMP, TIFF, AVIF and HEIC, SVG. */
const PICTURE = /^(\x89PNG|\xff\xd8\xff|GIF8|RIFF[^]{4}WEBP|BM|II\*\0|MM\0\*|[^]{4}ftyp(avi|hei|mif)|\s*(<\?xml[^>]*>\s*)?(<!--(?:(?!-->)[^])*-->\s*)*<svg)/;
const even = (text: string) => text.replaceAll('\r\n', '\n').trim();

/** An agent chose where it lies. All others lie where their program puts them. */
export const isChosen = ({ is }: T3File) => is === 'picture' || is === 'written';

/** Looks at a file piece by piece, from its beginning, and tells why it does not go to the archive, if it does not. */
export function lookedThrough({ is, name = '', begins }: T3File) {
  const all = createHash('sha256');
  let before = '';
  let read = 0;
  let first: string | undefined;
  return {
    sum: () => all.copy().digest('hex'),
    take: ({ path, stamp, size, bytes }: Exclude<Named, string>): Missing | undefined => {
      first ??= stamp;
      if (stamp !== first) return 'gone';
      const isFirst = read === 0;
      // One sign for each byte, so nothing is lost where a piece ends.
      const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString('latin1');
      if (isCalledLikeKey(path) || isCalledLikeKey(name) || holdsKey(before + text, isFirst)) return 'like-a-key';
      if (size > LONGEST_FILE) return 'too-long';
      if (isFirst && is === 'picture' && !PICTURE.test(text)) return 'elsewhere';
      if (isFirst && is === 'written' && begins === undefined) return 'elsewhere';
      if (isFirst && begins !== undefined && !even(Buffer.from(text, 'latin1').toString()).startsWith(even(begins))) return 'gone';
      all.update(bytes);
      before = text.slice(-LONGEST_SIGN);
      read += bytes.length;
      return !bytes.length && read !== size ? 'gone' : undefined;
    },
  };
}
