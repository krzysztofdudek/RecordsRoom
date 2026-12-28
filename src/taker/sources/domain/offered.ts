import { OLDER } from '../../../both/conversations/offers.ts';
import { fieldsOf } from '../../../both/json.ts';

/** From which source each kind of a tool's things is, as the cards name it. */
const SOURCES: ReadonlyMap<unknown, string> = new Map([['message', 'teams'], ['mail', 'mail'], ['event', 'calendar'], ['meeting', 'meetings'], ['answer', 'assistant'], ['handed', 'assistant']]);
export const HANDED: readonly string[] = [...new Set(SOURCES.values())];

export type OfferedFile = { name: string; sum: string; size: number };
/** What a tool has under this number. `place` is that to which it belongs, such as a chat, and `text` the thing as the tool said it, without its number and its area. `apart`: an older archive kept it away from agents. */
export type Offered = { at: number; from: string; its: string; numbered: number; source: string; place: string; id: string; area?: string; said?: string; names: string[]; files: OfferedFile[]; apart?: true; text: string };
/** `later`: this release has no place for it. */
export type NotOffered = { at: number; not: 'later' | 'unreadable'; area?: string; its?: string; numbered?: number };
/** Everything up to `upTo` was offered now or before. In another `series` the numbers mean other things. `last` is the highest one that the tool has. */
export type Offer = { series: string; upTo: number; last?: number; items: (Offered | NotOffered)[] };

const isText = (one: unknown): one is string => typeof one === 'string' && one !== '';
const isCount = (one: unknown): one is number => typeof one === 'number' && Number.isSafeInteger(one) && one >= 0;
const listOf = (one: unknown): unknown[] | undefined => one === undefined ? [] : Array.isArray(one) ? one : undefined;

function fileFrom(one: unknown): OfferedFile[] {
  const { name, sum, bytes } = fieldsOf(one);
  return isText(name) && typeof sum === 'string' && /^[0-9a-f]{64}$/.test(sum) && isCount(bytes) ? [{ name, sum, size: bytes }] : [];
}

/** To what a thing of an older archive belongs: a thread of T3, a conversation, a folder that was read in, or a chat. */
function withinOlder({ thread, conversation, collection, in: within }: Record<string, unknown>) {
  const [first] = Object.entries({ thread, conversation, collection, in: within }).filter(([, one]) => isText(one));
  return first && first.join('/');
}

function offeredFrom(at: number, item: Record<string, unknown>, isOlder: boolean): Offered | NotOffered {
  const { at: _, area: whose, was, ...thing } = item;
  const { kind, from, id, version, said, begins, seen, apart } = thing;
  const area = isText(whose) ? { area: whose } : {};
  // Taken for a no, it would come in beside all else.
  if (apart !== undefined && typeof apart !== 'boolean') return { at, not: 'unreadable', ...area };
  // An older archive hands over whatever it has. What the person had it forget says what may not come, and nobody heeds that yet.
  const source = isOlder ? isText(kind) && kind !== 'forgotten' ? OLDER : undefined : SOURCES.get(kind);
  // What a tool kept away from agents may not come in beside all else. An older archive has a folder for it.
  if (isText(kind) && source === undefined || !isOlder && apart === true) return { at, not: 'later', ...area, ...isText(id) ? { its: id } : {}, ...isCount(version) ? { numbered: version } : {} };
  const [names, listed] = [listOf(was), listOf(thing.files)];
  const files = listed?.flatMap(fileFrom);
  if (source === undefined || !isText(from) || !isText(id) || !isCount(version) || !names?.every(isText) || !files || files.length !== listed?.length) return { at, not: 'unreadable', ...area };
  const time = said ?? begins ?? (isOlder ? seen : undefined);
  const within = isOlder ? withinOlder(thing) : thing.in;
  return { at, from, its: id, numbered: version, source, place: JSON.stringify([from, isText(within) ? within : id]), id: `${String(kind)}/${id}`, ...area, ...isText(time) ? { said: time } : {}, names, files, ...isOlder && apart === true ? { apart } : {}, text: JSON.stringify(thing) };
}

/** What a tool offers behind this number, be it an older archive or not, or nothing when that is no answer: then nobody knows what its numbers mean. */
export function offerFrom(answer: unknown, after: number, isOlder = false): Offer | undefined {
  const { series, up_to: upTo, last, items } = fieldsOf(answer);
  if (!isText(series) || !isCount(upTo) || upTo < after || !Array.isArray(items)) return undefined;
  const all: Offer['items'] = [];
  let before = after;
  for (const item of items.map(fieldsOf)) {
    const { at } = item;
    if (!isCount(at) || at <= before || at > upTo) return undefined;
    all.push(offeredFrom(at, item, isOlder));
    before = at;
  }
  return { series, upTo, ...isCount(last) ? { last } : {}, items: all };
}

/** Bytes of a file, as a tool hands them over, or nothing when that is no answer. */
export function bytesFrom(answer: unknown): Uint8Array | undefined {
  const { bytes } = fieldsOf(answer);
  return typeof bytes === 'string' && /^[\w+/]*={0,2}$/.test(bytes) ? Buffer.from(bytes, 'base64') : undefined;
}

/** Whether nobody but this account can have said what stands in a file or a folder. What a tool put down is started in the person's name. */
export const isOnlyOf = (account: number, { uid, mode }: { uid: number; mode: number }) => uid === account && (mode & 0o022) === 0;

/** How a tool is started, by the file that it put down, or nothing when that does not say it. */
export function toolFrom(said: unknown): { start: [string, ...string[]]; older: boolean; called?: string } | undefined {
  const { tool, start, older } = fieldsOf(said);
  if (!isText(tool) || !Array.isArray(start) || !start.every((one) => typeof one === 'string')) return undefined;
  const [program, ...given] = start;
  return program?.startsWith('/') ? { start: [program, ...given], older: older === true, ...older === true ? { called: tool } : {} } : undefined;
}
