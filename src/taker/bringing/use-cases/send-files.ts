import { isBrought, type FileOf, type FilePart, type Heard } from '../../../both/line/offers.ts';
import type { Waiting } from '../ports/waiting.ts';
import type { Tries } from './bring.ts';
import { heldFile, PIECE } from './fetch.ts';
import { keep, type Shelf } from './make-room.ts';

type Ports = { waiting: Waiting; mayGo(): Promise<boolean>; say(part: FilePart): Promise<Heard>; isOver(): boolean; again(file: { of: string; sum: string }): Promise<FileOf | 'full'> };
/** `sent`: the row may go once more. `passed`: not now. `over`: the time was over before all of them were there. `stop`: the store takes no more in this look. */
type How = 'sent' | 'passed' | 'over' | 'stop';
/** These the store says of this file and not of the moment. */
const NEVER = ['not-allowed', 'failed', 'no-message', 'too-long'];

/** Sends one file, each part behind what the store has of it. `read` gives its bytes from there on. `lost`: there are none. */
export async function sendFile({ mayGo, say, isOver }: Pick<Ports, 'mayGo' | 'say' | 'isOver'>, { sum, size, ...of }: Omit<FilePart, 'from' | 'bytes'>, read: (from: number) => Promise<Uint8Array | undefined>): Promise<How | 'lost'> {
  for (let from = 0, bytes = ''; ;) {
    if (isOver()) return 'over';
    // A card may have come since the thing was said. The next look asks again.
    if (!await mayGo()) return 'over';
    const heard = await say({ ...of, sum, size, from, bytes });
    if (heard.said !== 'parts') return NEVER.includes(heard.said) ? 'passed' : 'stop';
    const { upTo } = heard;
    if (upTo === size) return 'sent';
    // It was thrown away, or does not go on.
    if (upTo < from || bytes && upTo === from) return 'passed';
    from = upTo;
    const got = await read(from);
    if (!got?.length) return 'lost';
    bytes = Buffer.from(got.subarray(0, PIECE)).toString('base64');
  }
}

/** Sends the files of one row that the store has not in this area, each from where it has it. */
export async function sendFiles({ waiting, mayGo, say, isOver, again }: Ports, shelf: Shelf, tries: Tries, key: string): Promise<How> {
  const { number, from: line, area } = tries.files.get(key)!;
  const copy = shelf.copies.get(number);
  const mine = copy?.files?.find(({ from }) => from === line);

  const send = (file: Extract<FileOf, { sum: string }>) => sendFile({ mayGo, say, isOver }, { area, source: 't3', sum: file.sum, size: file.size }, async (from) => {
    const held = heldFile(shelf, file.sum);
    const got = held ? await waiting.read(held.number, from) : 'damaged';
    return got === 'damaged' ? undefined : got;
  });

  for (const [at, file] of (mine?.all ?? []).entries()) {
    if (!isBrought(file)) continue;
    const how = await send(file);
    if (how === 'over' || how === 'stop') return how;
    if (how === 'passed') {
      tries.files.delete(key);
      const left = copy!.left.map((one) => one.from === line ? { ...one, at: one.at ?? tries.now } : one);
      return await keep(waiting, shelf, { ...copy!, left }) === 'full' ? 'stop' : how;
    }
    if (how === 'sent') continue;
    // Its copy is gone. The file may stand there still, and else the row goes without it.
    const got = await again(file);
    if (got === 'full') return 'stop';
    const now = shelf.copies.get(number)!;
    const all = mine!.all.with(at, { ...got, of: file.of });
    if (await keep(waiting, shelf, { ...now, files: now.files!.map((one) => one.from === line ? { from: line, all } : one) }) === 'full') return 'stop';
    break;
  }
  tries.files.delete(key);
  tries.since.delete(key);
  return 'sent';
}
