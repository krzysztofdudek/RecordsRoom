import { dirname, basename, join } from 'node:path';
import { claimantsOf, clientsAt, mayBring, restAt, whose, type Cards, type Found } from '../../../both/areas/offers.ts';
import { filesOf, tellsOf } from '../../../both/conversations/offers.ts';
import { wordKey, type Copy, type Lay } from '../domain/copy.ts';
import { isChosen } from '../domain/fetched.ts';
import type { Waiting } from '../ports/waiting.ts';
import { nameOfFile, pathIn } from './fetch.ts';
import { giveUp, type Shelf } from './make-room.ts';
import { linesOf } from './read-lines.ts';

/** The cards of this moment, and those of clients that were taken away. `stand`: they were the same at two looks in a row, a minute apart, and nothing else stood so since. `namesOf` gives the names of a folder on this computer, `repositoryOf` what Git says of the last of them, and `judged` whose each folder is that was asked for in this moment. `rest`: the area of the one card that takes what would wait. */
export type Seen = { cards: Cards; rest?: string; stand: boolean; isTaken: IsTaken; namesOf(folder: string): Promise<string[]>; repositoryOf(folder: string): Promise<Found>; judged: Map<string, Promise<ReturnType<typeof whose> | 'not here'>> };
/** Whether the store lets this computer bring a thing of this kind into this area. */
export type IsTaken = (area: string, source: string) => boolean;

/** Whose a thing of this kind is that was said in this folder. `not here`: its card does not have this computer bring it. */
function byFolder({ cards, namesOf, repositoryOf, judged }: Seen, here: string, source: string, folder: string | undefined) {
  const asks = async () => {
    const names = folder === undefined ? undefined : await namesOf(folder);
    const said = whose(cards, here, names, names ? await repositoryOf(names.at(-1)!) : 'unknown');
    return typeof said === 'string' || mayBring(cards.cards, here, said.area, source) ? said : 'not here' as const;
  };
  const key = JSON.stringify([source, folder]);
  const known = judged.get(key) ?? asks();
  judged.set(key, known);
  return known;
}

/** What would wait for a folder that nobody claims, given to the card that takes the rest. A doubt about a folder that stands there still waits. */
async function orTheRest(seen: Seen, here: string, source: string, folder: string | undefined, said: Awaited<ReturnType<typeof byFolder>>) {
  const { cards, rest, namesOf } = seen;
  if (rest === undefined || said !== 'nobody' && said !== 'two cards' && said !== 'unsure') return said;
  const gone = folder !== undefined && await isGone(seen, folder);
  if (said === 'unsure' && !gone) return said;
  const area = gone ? restAt(cards, await namesOf(folder), rest) : rest;
  return mayBring(cards.cards, here, area, source) ? { area } : 'not here';
}

/**
 * Whose a conversation is: the area that the store named, else the one that the person named, else the one that its folder tells. Else why it goes nowhere.
 * What an earlier store named counts only when the area that its folder tells comes to this one too.
 * `nobody`: no card names it. `two cards`: more than one does. `not here`: its card does not have this computer bring it.
 * `not yet`: the cards have not stood for a minute. A card that somebody replaces is gone for a moment, and by the others
 * alone what is its own would be another area's. `moved`: nobody can tell in which project it was said, and these are not
 * all of the same area. `stays`: the person left it here for good.
 */
export async function areaFor(seen: Seen, here: string, shelf: Shelf, { conversation, source, between }: Pick<Copy, 'conversation' | 'source' | 'between'>): Promise<{ area: string } | 'nobody' | 'two cards' | 'not here' | 'unsure' | 'no folder' | 'not yet' | 'moved' | 'stays'> {
  const { cards, stand } = seen;
  if (between) {
    const claimed = { ...seen, rest: undefined };
    const [from, to] = [await areaFor(claimed, here, shelf, { conversation: between.from, source }), await areaFor(claimed, here, shelf, { conversation: between.to, source })];
    if (from === 'not yet' || to === 'not yet') return 'not yet';
    if (typeof from === 'string' || typeof to === 'string' || from.area !== to.area) return 'moved';
    for (const folder of between.among ?? []) {
      const one = await byFolder(seen, here, source, folder || undefined);
      if (typeof one === 'string' || one.area !== to.area) return stand ? 'moved' : 'not yet';
    }
    return to;
  }
  const { folder, area, earlier } = shelf.conversations.get(conversation) ?? {};
  if (area !== undefined && !earlier) return mayBring(cards.cards, here, area, source) ? { area } : stand ? 'not here' : 'not yet';
  const word = shelf.words.get(wordKey(conversation));
  if (word) return word.area === undefined ? 'stays' : { area: word.area };
  if (!stand) return 'not yet';
  // What names no folder may have been said at a client's whose card is gone. A terminal has no name.
  const noFolder = () => seen.rest === undefined || cards.unread.length ? 'no folder' as const : mayBring(cards.cards, here, seen.rest, source) ? { area: seen.rest } : 'not here' as const;
  if (folder === undefined && conversation && cards.cards.some(({ isGone }) => isGone)) return noFolder();
  const said = await orTheRest(seen, here, source, folder, await byFolder(seen, here, source, folder));
  if (area !== undefined && typeof said === 'object' && seen.isTaken(said.area, source)) return mayBring(cards.cards, here, area, source) ? { area } : 'not here';
  return typeof said === 'string' && folder === undefined ? noFolder() : said;
}

/**
 * The areas between which the words of this copy may have been said, the one in which the thread goes on first. The store takes
 * them in one of these when it has them already. None when they may belong to one that it does not let this computer bring into.
 */
export async function eitherOf(seen: Seen, here: string, shelf: Shelf, { source, between }: Pick<Copy, 'source' | 'between'>, isTaken = seen.isTaken) {
  if (!between) return [];
  const all = [];
  for (const conversation of [between.to, between.from]) all.push(await areaFor({ ...seen, rest: undefined }, here, shelf, { conversation, source }));
  for (const folder of between.among ?? []) all.push(await byFolder(seen, here, source, folder || undefined));
  const areas = all.flatMap((one) => typeof one === 'string' || !isTaken(one.area, source) ? [] : [one.area]);
  return areas.length === all.length ? areas : [];
}

/** Whether something in a copy of which nobody can tell where it was said waits for that. When all areas that it may belong to come from here, the store is asked first. */
export const staysMoved = async (seen: Seen, here: string, shelf: Shelf, copy: Copy, isTaken = seen.isTaken) =>
  copy.left.some(({ why }) => why === 'unsure') || !(await eitherOf(seen, here, shelf, copy, isTaken)).length;

/** The area into which what waits in this copy may go now, if there is one. `unsure`: the store takes only what it has there already. */
export async function goesTo(seen: Seen, here: string, shelf: Shelf, copy: Copy): Promise<{ area?: string; unsure: boolean }> {
  const whose = await areaFor(seen, here, shelf, copy);
  const unsure = whose === 'moved';
  const area = unsure ? (await eitherOf(seen, here, shelf, copy))[0] : typeof whose === 'string' || !seen.isTaken(whose.area, copy.source) ? undefined : whose.area;
  return { ...area === undefined ? {} : { area }, unsure };
}

/** The folder in which such a file lies. */
export const folderOfFile = (name: string) => dirname(pathIn(name));
/** The files that a row names by a place which an agent chose, each by its name here, under the field that names it. */
export const chosenIn = (thread: string, row: string, text: string) => new Map(filesOf(text).filter(isChosen).map((one) => [one.of, nameOfFile(thread, row, one)]));
const layIn = (shelf: Shelf, name: string) => [...shelf.files.values()].find(({ path, lay }) => path === name && lay)?.lay;
/** Where a file lies now, and what Git says of its folder. */
async function lyingAt({ namesOf, repositoryOf }: Pick<Seen, 'namesOf' | 'repositoryOf'>, path: string) {
  const names = await namesOf(path);
  const real = names.at(-1)!;
  const found = await repositoryOf(dirname(real));
  return { names, found: typeof found === 'string' || !found.also ? found : { ...found, also: found.also.map((one) => join(one, basename(real))) } };
}
/** The same, to be noted with the file, unless nobody can tell. A key in an address is not noted. */
export async function layOf(seen: Pick<Seen, 'namesOf' | 'repositoryOf'>, path: string): Promise<Lay | undefined> {
  const { names, found } = await lyingAt(seen, path);
  if (found === 'gone' || found === 'unknown') return undefined;
  const bare = <T extends { addresses: readonly string[] }>(one: T) => ({ ...one, addresses: one.addresses.map((address) => address.replace(/:\/\/[^/@]*@/, '://')) });
  return { names, found: found === 'none' ? found : { ...bare(found), ...found.around ? { around: found.around.map(bare) } : {} } };
}
/**
 * Whether the file of this name may go along with a row of this area. A row is no leave for a file that lies at another one's. What was
 * noted when it was fetched counts before what stands there now. `unknown`: nobody can tell whether a client's card names the place, or two of the person's own do,
 * and the person said nothing of this file for this conversation.
 */
export async function mayGoAlong(seen: Seen, here: string, shelf: Shelf, conversation: string, name: string, area: string): Promise<'yes' | 'no' | 'unknown'> {
  const { names, found } = layIn(shelf, name) ?? await lyingAt(seen, pathIn(name));
  const said = whose(seen.cards, here, names, found);
  if (said === 'nobody' || typeof said === 'object' && said.area === area) return 'yes';
  // The folder is gone, and a repository of the person's own may have stood there too. The client's card still names it.
  if (said === 'unsure' && (found === 'gone' || found === 'unknown') && !seen.cards.unread.length && clientsAt(seen.cards, names.slice(-1)).length) return 'no';
  const isByOwn = () => whose({ ...seen.cards, cards: seen.cards.cards.filter(({ isOwn }) => isOwn) }, here, names, found) === said;
  if (said !== 'unsure' && !(said === 'two cards' && isByOwn())) return 'no';
  const word = shelf.words.get(wordKey(conversation, name));
  if (word) return word.area === area ? 'yes' : 'no';
  const gone = found === 'gone' && !seen.cards.unread.length;
  if (seen.rest === undefined || said === 'unsure' && !gone) return 'unknown';
  return (gone ? restAt(seen.cards, names.slice(-1), seen.rest) : seen.rest) === area ? 'yes' : 'no';
}

/** The clients whose cards name the place of a file. */
export const clientsOf = async (seen: Seen, shelf: Shelf, name: string) => clientsAt(seen.cards, (layIn(shelf, name) ?? await lyingAt(seen, pathIn(name))).names);

/** The areas of the cards that claim a folder together. */
export async function claimsOn({ cards, namesOf, repositoryOf }: Seen, here: string, folder: string) {
  const names = await namesOf(folder);
  return claimantsOf(cards, here, names, await repositoryOf(names.at(-1)!));
}
/** The same for the place of a file. */
export async function claimsOnFile(seen: Seen, here: string, shelf: Shelf, name: string) {
  const { names, found } = layIn(shelf, name) ?? await lyingAt(seen, pathIn(name));
  return claimantsOf(seen.cards, here, names, found);
}

/** Whether nobody can tell whose a folder is because it is no longer there. A card that cannot be read is told before that. */
export const isGone = async ({ cards, namesOf, repositoryOf }: Seen, folder: string) => !cards.unread.length && await repositoryOf((await namesOf(folder)).at(-1)!) === 'gone';
/** The same for a file of which nobody can tell whether it may go along. What was noted when it was fetched is still known. */
export const isFileGone = async (seen: Seen, shelf: Shelf, name: string) =>
  !seen.cards.unread.length && !layIn(shelf, name) && (await lyingAt(seen, pathIn(name))).found === 'gone';

/**
 * Finds the folder in which each conversation of Claude Code began: the first one that a line of it names. An agent that it sent out may
 * stand elsewhere, and goes with its conversation, so its own folder counts only when there is no file of the conversation.
 * `looked` is how far each copy was looked through while the taker runs.
 */
export async function findFolders(waiting: Waiting, shelf: Shelf, looked: Map<number, number>) {
  const { copies, conversations } = shelf;
  const known = new Set([...copies.values()].map(({ place }) => place));
  const find = async (copy: Copy) => {
    for await (const lines of linesOf(waiting, copy, Math.max(copy.kept, looked.get(copy.number) ?? 0))) {
      if (lines === 'damaged') {
        await giveUp(waiting, shelf, copy);
        return undefined;
      }
      for (const { text = '', next } of lines) {
        const { folder } = tellsOf(copy.source, text);
        if (folder !== undefined) return folder;
        looked.set(copy.number, next);
      }
    }
    return undefined;
  };
  for (const copy of [...copies.values()]) {
    const { conversation, place, damaged, source } = copy;
    if (source !== 'claude-code' || damaged || conversations.get(conversation)?.folder !== undefined || place !== conversation && known.has(conversation)) continue;
    const folder = await find(copy);
    if (folder === undefined) continue;
    const about = { ...conversations.get(conversation), folder };
    if (await waiting.knows(conversation, about) === 'full') return;
    conversations.set(conversation, about);
  }
}
