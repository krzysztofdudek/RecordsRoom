import { fieldsOf, fromJson } from '../../json.ts';
import { insideOf, OLDER } from './older.ts';

/** Why a thing, or a part of it, is not searched. `long`: a text of which only the beginning is. `attached`: something hangs on a message. `line`: nobody here knows the form of a line of a conversation. */
export type Lack = 'picture' | 'film' | 'pdf' | 'office' | 'packed' | 'file' | 'long' | 'attached' | 'line' | 'thing';
/** A file that an older archive handed over, by its folder and its name. Its bytes stand in `words`, or lie in the archive under `sum`. */
export type OlderFile = { name: string; words?: string; sum?: string; size?: number };
type Thing = { source: string; text: string; files?: readonly { of: string; sum?: string; size?: number }[] };

const KINDS: readonly [Lack, RegExp][] = [
  ['picture', /\.(png|jpe?g|gif|webp|hei[cf]|avif|tiff?|bmp|ico|psd|xcf|sketch|fig|dwg|dxf)$/i],
  ['film', /\.(mp4|m4v|mov|mkv|webm|avi|mp3|m4a|wav|flac|ogg|opus|aac)$/i],
  ['pdf', /\.pdf$/i],
  ['office', /\.(docx?|dotx?|odt|rtf|pages|xlsx?|xlsm|ods|numbers|pptx?|odp|key)$/i],
  ['packed', /\.(zip|gz|tgz|tar|7z|rar|bz2|xz|zst|jar)$/i],
];
/** What a file is by its name. One that may be a text is a `file`, and only its bytes tell. */
export const kindOfFile = (name: string): Lack => KINDS.find(([, ending]) => ending.test(name))?.[0] ?? 'file';
/** Claude Code keeps there what a command or a tool gave back, when that is long. */
export const isPrintout = (name: string) => /(^|\/)tool-results\//.test(name);

/** Nothing for any other thing. */
export function olderFileIn({ source, text, files = [] }: Thing): OlderFile | undefined {
  if (source !== OLDER) return undefined;
  const { kind, path, id, words, original } = fieldsOf(fromJson(text));
  if (kind !== 'file') return undefined;
  const name = typeof path === 'string' && path ? path : String(id);
  const inline = [original, words].find((one) => typeof one === 'string');
  if (inline !== undefined) return { name, words: inline };
  const its = files.find(({ of }) => of === 'original') ?? files.find(({ of }) => of === 'words') ?? (files.length === 1 ? files[0] : undefined);
  return { name, ...its?.sum === undefined ? {} : { sum: its.sum, size: its.size ?? 0 } };
}

/** The beginning of a file as text, or nothing when it is none. Half a sign at the end is left out, as long as more of the file follows. */
export function textFrom(bytes: Uint8Array, isAll: boolean): string | undefined {
  if (bytes.includes(0)) return undefined;
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes, { stream: !isAll });
  // What is no sign becomes another one, so the bytes are not the same again.
  const again = Buffer.from(text);
  return bytes.length - again.length < 4 && again.equals(bytes.subarray(0, again.length)) && (!isAll || again.length === bytes.length) ? text : undefined;
}

/** Why something of this thing was not read, when it is no file. */
export function lackOf({ source, text }: Thing, hasForm: boolean): Lack {
  const its = source === OLDER ? insideOf(text)?.source : source;
  const isLine = its !== undefined && ['t3', 'claude-code', 'codex', 'copilot'].includes(its) || ['line', 'row'].includes(String(source === OLDER && fieldsOf(fromJson(text)).kind));
  return hasForm ? 'attached' : isLine ? 'line' : 'thing';
}
