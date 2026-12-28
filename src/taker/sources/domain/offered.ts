import { fieldsOf } from '../../../both/json.ts';

/** From which source each kind of a tool's things is, as the cards name it. */
const SOURCES: ReadonlyMap<unknown, string> = new Map([['message', 'teams'], ['mail', 'mail'], ['event', 'calendar'], ['meeting', 'meetings'], ['answer', 'assistant'], ['handed', 'assistant']]);
export const HANDED: readonly string[] = [...new Set(SOURCES.values())];

export type OfferedFile = { name: string; sum: string; size: number };
/** What a tool has under this number. `place` is that to which it belongs, such as a chat, and `text` the thing as the tool said it, without its number and its area. */
export type Offered = { at: number; from: string; its: string; numbered: number; source: string; place: string; id: string; area?: string; said?: string; names: string[]; files: OfferedFile[]; text: string };
/** `later`: this release has no place for it. */
export type NotOffered = { at: number; not: 'later' | 'unreadable'; area?: string };
/** Everything up to `upTo` was offered now or before. In another `series` the numbers mean other things. */
export type Offer = { series: string; upTo: number; items: (Offered | NotOffered)[] };

const isText = (one: unknown): one is string => typeof one === 'string' && one !== '';
const isCount = (one: unknown): one is number => typeof one === 'number' && Number.isSafeInteger(one) && one >= 0;
const listOf = (one: unknown): unknown[] | undefined => one === undefined ? [] : Array.isArray(one) ? one : undefined;

function fileFrom(one: unknown): OfferedFile[] {
  const { name, sum, bytes } = fieldsOf(one);
  return isText(name) && typeof sum === 'string' && /^[0-9a-f]{64}$/.test(sum) && isCount(bytes) ? [{ name, sum, size: bytes }] : [];
}

function offeredFrom(at: number, item: Record<string, unknown>): Offered | NotOffered {
  const { at: _, area: whose, was, ...thing } = item;
  const { kind, from, id, version, said, begins, apart, in: within } = thing;
  const area = isText(whose) ? { area: whose } : {};
  const source = SOURCES.get(kind);
  // What the tool kept away from agents may not come in beside all else.
  if (isText(kind) && source === undefined || apart !== undefined && apart !== false) return { at, not: 'later', ...area };
  const [names, listed] = [listOf(was), listOf(thing.files)];
  const files = listed?.flatMap(fileFrom);
  if (source === undefined || !isText(from) || !isText(id) || !isCount(version) || !names?.every(isText) || !files || files.length !== listed?.length) return { at, not: 'unreadable', ...area };
  const time = said ?? begins;
  return { at, from, its: id, numbered: version, source, place: JSON.stringify([from, isText(within) ? within : id]), id: `${String(kind)}/${id}`, ...area, ...isText(time) ? { said: time } : {}, names, files, text: JSON.stringify(thing) };
}

/** What a tool offers behind this number, or nothing when that is no answer: then nobody knows what its numbers mean. */
export function offerFrom(answer: unknown, after: number): Offer | undefined {
  const { series, up_to: upTo, items } = fieldsOf(answer);
  if (!isText(series) || !isCount(upTo) || upTo < after || !Array.isArray(items)) return undefined;
  const all: Offer['items'] = [];
  let before = after;
  for (const item of items.map(fieldsOf)) {
    const { at } = item;
    if (!isCount(at) || at <= before || at > upTo) return undefined;
    all.push(offeredFrom(at, item));
    before = at;
  }
  return { series, upTo, items: all };
}

/** Bytes of a file, as a tool hands them over, or nothing when that is no answer. */
export function bytesFrom(answer: unknown): Uint8Array | undefined {
  const { bytes } = fieldsOf(answer);
  return typeof bytes === 'string' && /^[\w+/]*={0,2}$/.test(bytes) ? Buffer.from(bytes, 'base64') : undefined;
}

/** Whether nobody but this account can have said what stands in a file or a folder. What a tool put down is started in the person's name. */
export const isOnlyOf = (account: number, { uid, mode }: { uid: number; mode: number }) => uid === account && (mode & 0o022) === 0;

/** How a tool is started, by the file that it put down, or nothing when that does not say it. */
export function toolFrom(said: unknown): { start: [string, ...string[]]; older: boolean } | undefined {
  const { tool, start, older } = fieldsOf(said);
  if (!isText(tool) || !Array.isArray(start) || !start.every((one) => typeof one === 'string')) return undefined;
  const [program, ...given] = start;
  return program?.startsWith('/') ? { start: [program, ...given], older: older === true } : undefined;
}
